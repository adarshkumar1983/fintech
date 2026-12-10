import { Request, Response, Router } from 'express';
import mongoose, { FilterQuery } from 'mongoose';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { ITransaction, Transaction } from '../models/Transaction';
import { User } from '../models/User';
import { RateLimitError, ReauthRequiredError, syncUserBankEmails } from '../services/gmailSyncService';
import {
  generateSignedAutomationShortcutBuffer,
  generateSignedShortcutBuffer,
  getLanIpv4Address,
  isShortcutSigningSupported,
  ShortcutSigningUnavailableError,
} from '../services/iosShortcutService';
import { emitSmsWebhookEvent, smsEventBus, SmsWebhookEvent } from '../services/smsEventBus';
import {
  findUserBySmsToken,
  generateAndSaveSmsToken,
  getOrCreateSmsToken,
  ingestSmsForUser,
} from '../services/smsIngestService';
import { INDIAN_BANKS } from '../utils/banks';
import { categorizeTransaction, SpendCategory } from '../utils/categorizer';

const router = Router();

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function asStringParam(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function parseIstDateBoundary(raw: string, endOfDay: boolean): Date | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    if (y && m && d) {
      const startMs = Date.UTC(y, m - 1, d) - IST_OFFSET_MS;
      return new Date(endOfDay ? startMs + 24 * 60 * 60 * 1000 - 1 : startMs);
    }
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isValidHttpUrl(raw: string): boolean {
  if (raw.length > 512) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * POST /api/transactions/ingest-sms
 * Public webhook authenticated by per-user `x-ingest-token` (or Bearer `dt_sms_...`)
 * for real-time Android SMS forwarders and iOS Apple Shortcuts automations.
 */
router.post('/ingest-sms', async (req: Request, res: Response) => {
  try {
    const headerToken = asStringParam(req.headers['x-ingest-token']);
    const authHeader = asStringParam(req.headers.authorization);
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : undefined;
    const queryToken = asStringParam(req.query.token);

    const ingestToken = headerToken?.trim() || bearerToken || queryToken?.trim() || '';
    const user = await findUserBySmsToken(ingestToken);

    if (!user) {
      res.status(401).json({
        error: 'INVALID_INGEST_TOKEN',
        message: 'Invalid or missing SMS ingest token.',
      });
      return;
    }

    let payload: Record<string, unknown> = {};
    let rawTextBody = '';

    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      if (trimmed.startsWith('{')) {
        try {
          payload = JSON.parse(trimmed) as Record<string, unknown>;
        } catch {
          rawTextBody = trimmed;
        }
      } else {
        rawTextBody = trimmed;
      }
    } else if (req.body && typeof req.body === 'object') {
      payload = req.body as Record<string, unknown>;
    }

    const pickString = (val: unknown): string =>
      typeof val === 'string' ? val : '';

    const smsBody =
      pickString(payload.body) ||
      pickString(payload.text) ||
      pickString(payload.message) ||
      pickString(payload.msg) ||
      pickString(payload.sms) ||
      pickString(payload.content) ||
      pickString(payload.input) ||
      rawTextBody;
    const sender = (pickString(payload.sender) || pickString(payload.from)).trim();

    if (!smsBody.trim()) {
      console.warn('[SMS Webhook] Empty SMS body:', {
        email: user.email,
        contentType: req.headers['content-type'],
        bodyKeys: Object.keys(payload),
      });
      const now = new Date();
      await User.findByIdAndUpdate(user._id, {
        $set: {
          lastSmsWebhook: {
            receivedAt: now,
            status: 'MISSING_SMS_BODY',
            message: 'Shortcut reached server, but SMS text ("body") was empty.',
            ...(sender ? { sender } : {}),
          },
        },
      });
      emitSmsWebhookEvent({
        userId: String(user._id),
        status: 'MISSING_SMS_BODY',
        message: 'Shortcut reached server, but SMS text ("body") was empty.',
        receivedAt: now.toISOString(),
      });
      res.status(400).json({
        error: 'MISSING_SMS_BODY',
        message: 'Provide the SMS text in the "body" field.',
      });
      return;
    }

    const receivedAtRaw = payload.receivedAt ?? payload.timestamp;
    const result = await ingestSmsForUser({
      userId: String(user._id),
      body: smsBody,
      sender,
      receivedAt:
        typeof receivedAtRaw === 'string' || typeof receivedAtRaw === 'number'
          ? receivedAtRaw
          : undefined,
      source: 'SMS_WEBHOOK',
    });

    console.log('[SMS Webhook]', user.email, result.status, result.message);
    const now = new Date();
    await User.findByIdAndUpdate(user._id, {
      $set: {
        lastSmsWebhook: {
          receivedAt: now,
          status: result.status,
          message: result.message,
          ...(sender ? { sender } : {}),
          preview: smsBody.trim().slice(0, 80),
        },
      },
    });
    emitSmsWebhookEvent({
      userId: String(user._id),
      status: result.status,
      message: result.message,
      receivedAt: now.toISOString(),
    });

    const httpStatus = result.status === 'CREATED' ? 201 : 200;
    res.status(httpStatus).json(result);
  } catch (err) {
    console.error('[Transactions] SMS webhook ingest error:', err);
    res.status(500).json({
      error: 'SMS_INGEST_FAILED',
      message: 'Failed to process SMS alert.',
    });
  }
});

router.use(requireAuth);

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns start-of-day, start-of-week (Monday), and start-of-month Date objects in IST (+05:30).
 */
function getIstPeriodStarts(now = new Date()): {
  todayStart: Date;
  weekStart: Date;
  monthStart: Date;
} {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);

  const year = istNow.getUTCFullYear();
  const month = istNow.getUTCMonth();
  const date = istNow.getUTCDate();
  const dayOfWeek = istNow.getUTCDay(); // 0 = Sun, 1 = Mon ...
  const daysSinceMonday = (dayOfWeek + 6) % 7;

  const todayStart = new Date(Date.UTC(year, month, date) - IST_OFFSET_MS);
  const weekStart = new Date(
    Date.UTC(year, month, date - daysSinceMonday) - IST_OFFSET_MS
  );
  const monthStart = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS);

  return { todayStart, weekStart, monthStart };
}

function toIstDateKey(date: Date): string {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatIstShortLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

/**
 * POST /api/transactions/sync
 * Triggers Gmail inbox sync for the authenticated user.
 */
router.post('/sync', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const result = await syncUserBankEmails(req.userId);
    res.json({
      message:
        result.newlyDetectedCount > 0
          ? `Found ${result.newlyDetectedCount} new debit transaction${result.newlyDetectedCount === 1 ? '' : 's'}.`
          : 'Inbox is up to date. No new debit transactions found.',
      ...result,
    });
  } catch (err) {
    if (err instanceof ReauthRequiredError) {
      res.status(401).json({
        error: 'REAUTH_REQUIRED',
        message: err.message,
      });
      return;
    }

    if (err instanceof RateLimitError) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: err.message,
      });
      return;
    }

    console.error('[Transactions] Sync error:', err);
    res.status(500).json({
      error: 'SYNC_FAILED',
      message: 'Failed to sync bank alert emails from Gmail.',
    });
  }
});

/**
 * GET /api/transactions
 * Paginated list of detected debit transactions with filters & sorting.
 */
router.get('/', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const search = asStringParam(req.query.search);
    const bank = asStringParam(req.query.bank);
    const paymentMode = asStringParam(req.query.paymentMode);
    const startDate = asStringParam(req.query.startDate);
    const endDate = asStringParam(req.query.endDate);
    const minAmount = asStringParam(req.query.minAmount);
    const maxAmount = asStringParam(req.query.maxAmount);
    const page = asStringParam(req.query.page) ?? '1';
    const limit = asStringParam(req.query.limit) ?? '20';
    const sortBy = asStringParam(req.query.sortBy) ?? 'transactionDate';
    const sortOrder = asStringParam(req.query.sortOrder) ?? 'desc';

    const filter: FilterQuery<ITransaction> = {
      userId: new mongoose.Types.ObjectId(req.userId),
    };

    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim().slice(0, 120)), 'i');
      filter.$or = [
        { merchant: rx },
        { vpa: rx },
        { utrNumber: rx },
        { bankName: rx },
        { rawSubject: rx },
      ];
    }

    if (bank && bank !== 'all') {
      filter.bankName = bank;
    }

    if (paymentMode && paymentMode !== 'all') {
      filter.paymentMode = paymentMode;
    }

    if (startDate || endDate) {
      const dateQuery: Record<string, Date> = {};
      if (startDate) {
        const start = parseIstDateBoundary(startDate, false);
        if (start) {
          dateQuery.$gte = start;
        }
      }
      if (endDate) {
        const end = parseIstDateBoundary(endDate, true);
        if (end) {
          dateQuery.$lte = end;
        }
      }
      if (Object.keys(dateQuery).length > 0) {
        filter.transactionDate = dateQuery;
      }
    }

    if (minAmount || maxAmount) {
      const amountQuery: Record<string, number> = {};
      if (minAmount !== undefined && minAmount !== '') {
        const minVal = Number(minAmount);
        if (Number.isFinite(minVal)) amountQuery.$gte = minVal;
      }
      if (maxAmount !== undefined && maxAmount !== '') {
        const maxVal = Number(maxAmount);
        if (Number.isFinite(maxVal)) amountQuery.$lte = maxVal;
      }
      if (Object.keys(amountQuery).length > 0) {
        filter.amount = amountQuery;
      }
    }

    const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const allowedSortFields = new Set([
      'transactionDate',
      'amount',
      'merchant',
      'bankName',
      'paymentMode',
    ]);
    const sortField = allowedSortFields.has(sortBy) ? sortBy : 'transactionDate';
    const sortDir = sortOrder === 'asc' ? 1 : -1;

    const [transactions, totalCount, banks] = await Promise.all([
      Transaction.find(filter)
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Transaction.countDocuments(filter),
      Transaction.distinct('bankName', {
        userId: new mongoose.Types.ObjectId(req.userId),
      }),
    ]);

    res.json({
      transactions,
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limitNum)),
      },
      availableBanks: banks.sort(),
    });
  } catch (err) {
    console.error('[Transactions] List error:', err);
    res.status(500).json({
      error: 'FETCH_FAILED',
      message: 'Failed to fetch transactions.',
    });
  }
});

/**
 * GET /api/transactions/summary
 * Returns totals for today, this week, this month, plus breakdown by bank and top merchants.
 */
router.get('/summary', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const userObjectId = new mongoose.Types.ObjectId(req.userId);
    const { todayStart, weekStart, monthStart } = getIstPeriodStarts();

    const [user, statsAgg, byBankAgg, topMerchantsAgg] = await Promise.all([
      User.findById(req.userId).select('lastSyncedAt needsReauth').lean(),
      Transaction.aggregate<{
        _id: null;
        totalCount: number;
        totalAllTime: number;
        totalToday: number;
        countToday: number;
        totalThisWeek: number;
        countThisWeek: number;
        totalThisMonth: number;
        countThisMonth: number;
      }>([
        { $match: { userId: userObjectId } },
        {
          $group: {
            _id: null,
            totalCount: { $sum: 1 },
            totalAllTime: { $sum: '$amount' },
            totalToday: {
              $sum: {
                $cond: [{ $gte: ['$transactionDate', todayStart] }, '$amount', 0],
              },
            },
            countToday: {
              $sum: {
                $cond: [{ $gte: ['$transactionDate', todayStart] }, 1, 0],
              },
            },
            totalThisWeek: {
              $sum: {
                $cond: [{ $gte: ['$transactionDate', weekStart] }, '$amount', 0],
              },
            },
            countThisWeek: {
              $sum: {
                $cond: [{ $gte: ['$transactionDate', weekStart] }, 1, 0],
              },
            },
            totalThisMonth: {
              $sum: {
                $cond: [{ $gte: ['$transactionDate', monthStart] }, '$amount', 0],
              },
            },
            countThisMonth: {
              $sum: {
                $cond: [{ $gte: ['$transactionDate', monthStart] }, 1, 0],
              },
            },
          },
        },
      ]),
      Transaction.aggregate<{
        bankName: string;
        totalAmount: number;
        count: number;
      }>([
        { $match: { userId: userObjectId } },
        {
          $group: {
            _id: '$bankName',
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { totalAmount: -1 } },
        {
          $project: {
            _id: 0,
            bankName: '$_id',
            totalAmount: { $round: ['$totalAmount', 2] },
            count: 1,
          },
        },
      ]),
      Transaction.aggregate<{
        merchant: string;
        totalAmount: number;
        count: number;
      }>([
        { $match: { userId: userObjectId } },
        { $sort: { transactionDate: -1 } },
        {
          $group: {
            _id: { $toLower: '$merchant' },
            merchant: { $first: '$merchant' },
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { totalAmount: -1 } },
        { $limit: 5 },
        {
          $project: {
            _id: 0,
            merchant: 1,
            totalAmount: { $round: ['$totalAmount', 2] },
            count: 1,
          },
        },
      ]),
    ]);

    const summary = statsAgg[0] ?? {
      totalCount: 0,
      totalAllTime: 0,
      totalToday: 0,
      countToday: 0,
      totalThisWeek: 0,
      countThisWeek: 0,
      totalThisMonth: 0,
      countThisMonth: 0,
    };

    res.json({
      totalToday: Math.round(summary.totalToday * 100) / 100,
      countToday: summary.countToday,
      totalThisWeek: Math.round(summary.totalThisWeek * 100) / 100,
      countThisWeek: summary.countThisWeek,
      totalThisMonth: Math.round(summary.totalThisMonth * 100) / 100,
      countThisMonth: summary.countThisMonth,
      totalAllTime: Math.round(summary.totalAllTime * 100) / 100,
      totalCount: summary.totalCount,
      lastSyncedAt: user?.lastSyncedAt ?? null,
      needsReauth: user?.needsReauth ?? false,
      byBank: byBankAgg,
      topMerchants: topMerchantsAgg,
    });
  } catch (err) {
    console.error('[Transactions] Summary error:', err);
    res.status(500).json({
      error: 'SUMMARY_FAILED',
      message: 'Failed to compute transaction summary.',
    });
  }
});

/**
 * GET /api/transactions/analytics
 * Detailed spend analytics: daily trend, categories ("where spent"), banks, modes, ticket sizes, and top payees.
 */
router.get('/analytics', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const days = asStringParam(req.query.days) ?? '30';
    const bank = asStringParam(req.query.bank) ?? 'all';
    const paymentMode = asStringParam(req.query.paymentMode) ?? 'all';

    const filter: FilterQuery<ITransaction> = {
      userId: new mongoose.Types.ObjectId(req.userId),
    };

    if (bank && bank !== 'all') {
      filter.bankName = bank;
    }

    if (paymentMode && paymentMode !== 'all') {
      filter.paymentMode = paymentMode;
    }

    const numericDays =
      days === 'all' ? null : Math.min(365, Math.max(1, Number.parseInt(days, 10) || 30));

    if (numericDays !== null) {
      const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
      const nowIst = new Date(Date.now() + IST_OFFSET_MS);
      const startIst = new Date(
        Date.UTC(
          nowIst.getUTCFullYear(),
          nowIst.getUTCMonth(),
          nowIst.getUTCDate() - (numericDays - 1)
        ) - IST_OFFSET_MS
      );
      filter.transactionDate = { $gte: startIst };
    }

    const [txns, availableBanks] = await Promise.all([
      Transaction.find(filter)
        .sort({ transactionDate: -1 })
        .select('amount merchant vpa paymentMode bankName transactionDate rawSnippet')
        .lean(),
      Transaction.distinct('bankName', {
        userId: new mongoose.Types.ObjectId(req.userId),
      }),
    ]);

    const round2 = (n: number) => Math.round(n * 100) / 100;

    let totalSpent = 0;
    let maxTxn: {
      amount: number;
      merchant: string;
      bankName: string;
      transactionDate: Date;
    } | null = null;

    const categoryMap = new Map<SpendCategory, { totalAmount: number; count: number }>();
    const bankMap = new Map<string, { totalAmount: number; count: number }>();
    const modeMap = new Map<string, { totalAmount: number; count: number }>();
    const dailyMap = new Map<string, { totalAmount: number; count: number }>();
    const merchantMap = new Map<
      string,
      {
        merchant: string;
        category: SpendCategory;
        bankName: string;
        totalAmount: number;
        count: number;
        lastDate: Date;
      }
    >();

    const bucketDefs = [
      { label: 'Under ₹100', min: 0, max: 100 },
      { label: '₹100 – ₹500', min: 100, max: 500 },
      { label: '₹500 – ₹2,000', min: 500, max: 2000 },
      { label: '₹2,000 – ₹10,000', min: 2000, max: 10000 },
      { label: '₹10,000+', min: 10000, max: Infinity },
    ];
    const bucketStats = bucketDefs.map((b) => ({
      label: b.label,
      totalAmount: 0,
      count: 0,
    }));

    for (const txn of txns) {
      totalSpent += txn.amount;
      if (!maxTxn || txn.amount > maxTxn.amount) {
        maxTxn = {
          amount: txn.amount,
          merchant: txn.merchant,
          bankName: txn.bankName,
          transactionDate: txn.transactionDate,
        };
      }

      const category = categorizeTransaction({
        merchant: txn.merchant,
        vpa: txn.vpa,
        paymentMode: txn.paymentMode,
        rawSnippet: txn.rawSnippet,
      });

      const catEntry = categoryMap.get(category) ?? { totalAmount: 0, count: 0 };
      catEntry.totalAmount += txn.amount;
      catEntry.count += 1;
      categoryMap.set(category, catEntry);

      const bankEntry = bankMap.get(txn.bankName) ?? { totalAmount: 0, count: 0 };
      bankEntry.totalAmount += txn.amount;
      bankEntry.count += 1;
      bankMap.set(txn.bankName, bankEntry);

      const modeEntry = modeMap.get(txn.paymentMode) ?? { totalAmount: 0, count: 0 };
      modeEntry.totalAmount += txn.amount;
      modeEntry.count += 1;
      modeMap.set(txn.paymentMode, modeEntry);

      const dayKey = toIstDateKey(new Date(txn.transactionDate));
      const dayEntry = dailyMap.get(dayKey) ?? { totalAmount: 0, count: 0 };
      dayEntry.totalAmount += txn.amount;
      dayEntry.count += 1;
      dailyMap.set(dayKey, dayEntry);

      const mKey = txn.merchant.trim().toLowerCase();
      const mEntry = merchantMap.get(mKey);
      if (!mEntry) {
        merchantMap.set(mKey, {
          merchant: txn.merchant,
          category,
          bankName: txn.bankName,
          totalAmount: txn.amount,
          count: 1,
          lastDate: new Date(txn.transactionDate),
        });
      } else {
        mEntry.totalAmount += txn.amount;
        mEntry.count += 1;
        if (new Date(txn.transactionDate) > mEntry.lastDate) {
          mEntry.lastDate = new Date(txn.transactionDate);
        }
      }

      const bucketIdx = bucketDefs.findIndex(
        (b) => txn.amount >= b.min && txn.amount < b.max
      );
      if (bucketIdx >= 0 && bucketStats[bucketIdx]) {
        bucketStats[bucketIdx].totalAmount += txn.amount;
        bucketStats[bucketIdx].count += 1;
      }
    }

    const safeTotal = totalSpent > 0 ? totalSpent : 1;

    // Build continuous daily timeline for 7d/30d windows, or sorted active days for longer windows
    const dailyTrend: Array<{
      date: string;
      label: string;
      totalAmount: number;
      count: number;
    }> = [];

    if (numericDays !== null && numericDays <= 90) {
      const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
      const nowIst = new Date(Date.now() + IST_OFFSET_MS);
      for (let i = numericDays - 1; i >= 0; i--) {
        const dt = new Date(
          Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() - i) -
            IST_OFFSET_MS
        );
        const key = toIstDateKey(dt);
        const entry = dailyMap.get(key);
        dailyTrend.push({
          date: key,
          label: formatIstShortLabel(key),
          totalAmount: round2(entry?.totalAmount ?? 0),
          count: entry?.count ?? 0,
        });
      }
    } else {
      for (const [key, entry] of Array.from(dailyMap.entries()).sort((a, b) =>
        a[0].localeCompare(b[0])
      )) {
        dailyTrend.push({
          date: key,
          label: formatIstShortLabel(key),
          totalAmount: round2(entry.totalAmount),
          count: entry.count,
        });
      }
    }

    const byCategory = Array.from(categoryMap.entries())
      .map(([category, v]) => ({
        category,
        totalAmount: round2(v.totalAmount),
        count: v.count,
        percentage: round2((v.totalAmount / safeTotal) * 100),
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const byBank = Array.from(bankMap.entries())
      .map(([bankName, v]) => ({
        bankName,
        totalAmount: round2(v.totalAmount),
        count: v.count,
        percentage: round2((v.totalAmount / safeTotal) * 100),
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const byPaymentMode = Array.from(modeMap.entries())
      .map(([mode, v]) => ({
        paymentMode: mode,
        totalAmount: round2(v.totalAmount),
        count: v.count,
        percentage: round2((v.totalAmount / safeTotal) * 100),
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const topMerchants = Array.from(merchantMap.values())
      .map((m) => ({
        merchant: m.merchant,
        category: m.category,
        bankName: m.bankName,
        totalAmount: round2(m.totalAmount),
        count: m.count,
        lastDate: m.lastDate,
        percentage: round2((m.totalAmount / safeTotal) * 100),
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount)
      .slice(0, 10);

    res.json({
      overview: {
        totalSpent: round2(totalSpent),
        transactionCount: txns.length,
        averageSpend: txns.length > 0 ? round2(totalSpent / txns.length) : 0,
        uniqueMerchants: merchantMap.size,
        maxTransaction: maxTxn,
      },
      dailyTrend,
      byCategory,
      byBank,
      byPaymentMode,
      spendBuckets: bucketStats.map((b) => ({
        label: b.label,
        totalAmount: round2(b.totalAmount),
        count: b.count,
      })),
      topMerchants,
      availableBanks: availableBanks.sort(),
    });
  } catch (err) {
    console.error('[Transactions] Analytics error:', err);
    res.status(500).json({
      error: 'ANALYTICS_FAILED',
      message: 'Failed to compute spend analytics.',
    });
  }
});

/**
 * GET /api/transactions/banks
 * Lists all supported Indian banks (searchable by query/category) merged with user transaction stats.
 */
router.get('/banks', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const search = asStringParam(req.query.search) ?? '';
    const category = asStringParam(req.query.category) ?? 'all';

    const userObjectId = new mongoose.Types.ObjectId(req.userId);
    const statsAgg = await Transaction.aggregate<{
      _id: string;
      totalAmount: number;
      count: number;
    }>([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: '$bankName',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
    ]);

    const statsMap = new Map(
      statsAgg.map((item) => [
        item._id,
        {
          totalAmount: Math.round(item.totalAmount * 100) / 100,
          count: item.count,
        },
      ])
    );

    const q = search.trim().toLowerCase();

    const banks = INDIAN_BANKS.map((bank) => {
      const stats = statsMap.get(bank.name);
      return {
        name: bank.name,
        shortName: bank.shortName,
        category: bank.category,
        senderKeywords: bank.senderKeywords,
        transactionCount: stats?.count ?? 0,
        totalAmount: stats?.totalAmount ?? 0,
      };
    }).filter((bank) => {
      if (category && category !== 'all' && bank.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        bank.name.toLowerCase().includes(q) ||
        bank.shortName.toLowerCase().includes(q) ||
        bank.category.toLowerCase().includes(q) ||
        bank.senderKeywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });

    res.json({
      banks,
      totalSupported: INDIAN_BANKS.length,
    });
  } catch (err) {
    console.error('[Transactions] Banks list error:', err);
    res.status(500).json({
      error: 'BANKS_FETCH_FAILED',
      message: 'Failed to fetch supported banks.',
    });
  }
});

function resolveSmsWebhookUrls(req: Request): {
  webhookUrl: string;
  lanWebhookUrl: string;
} {
  const forwardedProto = asStringParam(req.headers['x-forwarded-proto']);
  const protocol = forwardedProto?.split(',')[0]?.trim() || req.protocol;
  const host = req.get('host') ?? `localhost:${process.env.PORT ?? 5001}`;
  const webhookUrl = `${protocol}://${host}/api/transactions/ingest-sms`;

  const lanIp = getLanIpv4Address();
  if (lanIp && /^(?:localhost|127\.0\.0\.1)(?::(\d+))?$/i.test(host)) {
    const portPart = host.includes(':') ? `:${host.split(':')[1]}` : '';
    return {
      webhookUrl,
      lanWebhookUrl: `http://${lanIp}${portPart}/api/transactions/ingest-sms`,
    };
  }

  return { webhookUrl, lanWebhookUrl: webhookUrl };
}

/**
 * GET /api/transactions/sms-config
 * Returns the user's personal SMS ingest webhook URL and token (for Android & iOS Shortcuts).
 */
router.get('/sms-config', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const [ingestToken, userDoc] = await Promise.all([
      getOrCreateSmsToken(req.userId),
      User.findById(req.userId).select('lastSmsWebhook').lean(),
    ]);
    const { webhookUrl, lanWebhookUrl } = resolveSmsWebhookUrls(req);

    res.json({
      ingestToken,
      webhookUrl,
      lanWebhookUrl,
      lastSmsWebhook: userDoc?.lastSmsWebhook ?? null,
      shortcutSigningSupported: isShortcutSigningSupported(),
    });
  } catch (err) {
    console.error('[Transactions] SMS config error:', err);
    res.status(500).json({
      error: 'SMS_CONFIG_FAILED',
      message: 'Failed to load SMS ingest configuration.',
    });
  }
});

/**
 * POST /api/transactions/sms-config/regenerate
 * Rotates the user's SMS ingest token, invalidating the previous token.
 */
router.post('/sms-config/regenerate', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const ingestToken = await generateAndSaveSmsToken(req.userId);
    const { webhookUrl, lanWebhookUrl } = resolveSmsWebhookUrls(req);

    res.json({
      ingestToken,
      webhookUrl,
      lanWebhookUrl,
      shortcutSigningSupported: isShortcutSigningSupported(),
    });
  } catch (err) {
    console.error('[Transactions] SMS token regenerate error:', err);
    res.status(500).json({
      error: 'SMS_TOKEN_REGENERATE_FAILED',
      message: 'Failed to regenerate SMS ingest token.',
    });
  }
});

/**
 * GET /api/transactions/ios-shortcut
 * Generates and downloads a pre-configured, signed Apple `.shortcut` file for iOS/macOS.
 */
router.get('/ios-shortcut', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const ingestToken = await getOrCreateSmsToken(req.userId);
    const { lanWebhookUrl } = resolveSmsWebhookUrls(req);
    const customUrl = asStringParam(req.query.webhookUrl)?.trim();
    if (customUrl && !isValidHttpUrl(customUrl)) {
      res.status(400).json({
        error: 'INVALID_WEBHOOK_URL',
        message: 'Webhook URL must be a valid http:// or https:// URL.',
      });
      return;
    }
    const targetUrl = customUrl || lanWebhookUrl;

    const { buffer, isTemplate } = await generateSignedShortcutBuffer({
      webhookUrl: targetUrl,
      ingestToken,
    });

    console.log('[iOS Shortcut] Served signed shortcut:', {
      userId: req.userId,
      targetUrl,
      isTemplate,
      bytes: buffer.length,
      magic: buffer.subarray(0, 4).toString('utf8'),
    });

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Shortcut-Template', isTemplate ? 'true' : 'false');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="DebitTrack-SMS-Ingest.shortcut"'
    );
    res.send(buffer);
  } catch (err) {
    if (err instanceof ShortcutSigningUnavailableError) {
      res.status(501).json({
        error: 'SHORTCUT_SIGNING_UNAVAILABLE',
        message: err.message,
      });
      return;
    }

    console.error('[Transactions] iOS Shortcut generation error:', err);
    res.status(500).json({
      error: 'SHORTCUT_GENERATION_FAILED',
      message: 'Failed to generate Apple Shortcut file.',
    });
  }
});

/**
 * GET /api/transactions/ios-automation-shortcut
 * Serves the signed companion Message Triggers bundle (`Sent Rs`, `debited`, `spent`, `HSBC`).
 */
router.get('/ios-automation-shortcut', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const { buffer, isTemplate } = await generateSignedAutomationShortcutBuffer();
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Shortcut-Template', isTemplate ? 'true' : 'false');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="DebitTrack-Message-Triggers.shortcut"'
    );
    res.send(buffer);
  } catch (err) {
    if (err instanceof ShortcutSigningUnavailableError) {
      res.status(501).json({
        error: 'SHORTCUT_SIGNING_UNAVAILABLE',
        message: err.message,
      });
      return;
    }

    console.error('[Transactions] iOS Automation Shortcut generation error:', err);
    res.status(500).json({
      error: 'SHORTCUT_GENERATION_FAILED',
      message: 'Failed to generate Apple Message Triggers shortcut file.',
    });
  }
});

/**
 * POST /api/transactions/paste-sms
 * Parses and stores a bank SMS pasted directly into the web dashboard.
 */
router.post('/paste-sms', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const { body, sender, receivedAt } = (req.body ?? {}) as {
      body?: string;
      sender?: string;
      receivedAt?: string | number;
    };

    if (!body || !body.trim()) {
      res.status(400).json({
        error: 'MISSING_SMS_BODY',
        message: 'Please paste a bank transaction SMS.',
      });
      return;
    }

    const result = await ingestSmsForUser({
      userId: req.userId,
      body,
      sender,
      receivedAt,
      source: 'SMS_MANUAL',
    });

    if (result.status === 'UNPARSED' || result.status === 'IGNORED') {
      res.status(422).json(result);
      return;
    }

    res.status(result.status === 'CREATED' ? 201 : 200).json(result);
  } catch (err) {
    console.error('[Transactions] Paste SMS error:', err);
    res.status(500).json({
      error: 'PASTE_SMS_FAILED',
      message: 'Failed to parse and save pasted SMS.',
    });
  }
});

/**
 * GET /api/transactions/events
 * Server-Sent Events stream notifying the open dashboard when an SMS webhook arrives.
 */
router.get('/events', (req: AuthenticatedRequest, res: Response) => {
  if (!req.userId) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const channel = `user:${req.userId}`;
  const onEvent = (payload: SmsWebhookEvent) => {
    if (res.writableEnded || res.destroyed) return;
    try {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch {
      // Ignore write failures on closed sockets
    }
  };

  smsEventBus.on(channel, onEvent);
  const keepAlive = setInterval(() => {
    if (res.writableEnded || res.destroyed) return;
    try {
      res.write(': ping\n\n');
    } catch {
      // Ignore write failures on closed sockets
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    smsEventBus.off(channel, onEvent);
  });
});

export default router;
