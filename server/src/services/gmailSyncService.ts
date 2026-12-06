import { gmail_v1, google } from 'googleapis';
import { createOAuth2Client } from '../routes/authRoutes';
import { Transaction } from '../models/Transaction';
import { IUser, User } from '../models/User';
import { decryptToken, encryptToken } from '../utils/crypto';
import { buildBankGmailQueries } from '../utils/banks';
import { parseBankEmail } from '../utils/emailParser';
import { emitSmsWebhookEvent } from './smsEventBus';

export const BANK_ALERT_GMAIL_QUERIES = buildBankGmailQueries();

export class ReauthRequiredError extends Error {
  constructor(message = 'Google authorization expired or revoked. Please sign in again.') {
    super(message);
    this.name = 'ReauthRequiredError';
  }
}

export class RateLimitError extends Error {
  constructor(message = 'Gmail API rate limit reached. Please retry in a minute.') {
    super(message);
    this.name = 'RateLimitError';
  }
}

export interface SyncSummaryResult {
  newlyDetectedCount: number;
  totalScanned: number;
  skippedDuplicates: number;
  ignoredCount: number;
  unparsedCount: number;
  lastSyncedAt: Date;
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

interface ExtractedBody {
  text: string;
  isHtml: boolean;
}

/**
 * Recursively extracts text/plain (preferred) or text/html body from a Gmail message payload.
 */
export function extractEmailBody(payload?: gmail_v1.Schema$MessagePart): ExtractedBody {
  if (!payload) {
    return { text: '', isHtml: false };
  }

  let plainText = '';
  let htmlText = '';

  const walk = (part: gmail_v1.Schema$MessagePart): void => {
    const mime = (part.mimeType ?? '').toLowerCase();

    if (part.body?.data) {
      const decoded = decodeBase64Url(part.body.data);
      if (mime === 'text/plain' && !plainText) {
        plainText = decoded;
      } else if (mime === 'text/html' && !htmlText) {
        htmlText = decoded;
      } else if (!mime.startsWith('multipart/') && !plainText && !htmlText) {
        plainText = decoded;
      }
    }

    if (part.parts && part.parts.length > 0) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);

  if (plainText) {
    return { text: plainText, isHtml: false };
  }
  if (htmlText) {
    return { text: htmlText, isHtml: true };
  }
  return { text: '', isHtml: false };
}

function getHeader(
  headers: gmail_v1.Schema$MessagePartHeader[] | undefined,
  name: string
): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  const found = headers.find((h) => (h.name ?? '').toLowerCase() === target);
  return found?.value ?? '';
}

function isInsufficientScopeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    message?: string;
    code?: number | string;
    status?: number;
    errors?: Array<{ reason?: string; message?: string }>;
    response?: {
      status?: number;
      headers?: Record<string, string>;
    };
  };
  const status = e.status ?? e.code ?? e.response?.status;
  if (status !== 403) return false;

  const hasInsufficientReason = e.errors?.some(
    (item) => item.reason === 'insufficientPermissions'
  );
  const wwwAuth = e.response?.headers?.['www-authenticate'] ?? '';
  return (
    Boolean(hasInsufficientReason) ||
    /insufficient_scope/i.test(wwwAuth) ||
    (typeof e.message === 'string' && /insufficient permission/i.test(e.message))
  );
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    status?: number;
    code?: number | string;
    errors?: Array<{ reason?: string }>;
  };
  const status = e.status ?? e.code;
  if (status === 429) return true;
  return (
    status === 403 &&
    Boolean(e.errors?.some((item) => item.reason === 'rateLimitExceeded'))
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isInvalidGrantError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    message?: string;
    code?: number | string;
    response?: { data?: { error?: string } };
  };
  const oauthError = e.response?.data?.error;
  if (oauthError === 'invalid_grant' || oauthError === 'invalid_token') {
    return true;
  }
  if (e.code === 401) return true;
  return typeof e.message === 'string' && /invalid_grant|invalid credentials/i.test(e.message);
}

async function getAuthorizedGmailClient(user: IUser): Promise<gmail_v1.Gmail> {
  if (user.needsReauth) {
    throw new ReauthRequiredError();
  }

  const oauth2Client = createOAuth2Client();
  const decryptedAccessToken = decryptToken(user.accessToken);
  const decryptedRefreshToken = user.refreshToken
    ? decryptToken(user.refreshToken)
    : undefined;

  oauth2Client.setCredentials({
    access_token: decryptedAccessToken,
    ...(decryptedRefreshToken ? { refresh_token: decryptedRefreshToken } : {}),
    ...(user.tokenExpiry ? { expiry_date: user.tokenExpiry.getTime() } : {}),
  });

  // Persist refreshed tokens automatically whenever googleapis refreshes them
  oauth2Client.on('tokens', (newTokens) => {
    const updates: Record<string, unknown> = {};
    if (newTokens.access_token) {
      updates.accessToken = encryptToken(newTokens.access_token);
    }
    if (newTokens.refresh_token) {
      updates.refreshToken = encryptToken(newTokens.refresh_token);
    }
    if (newTokens.expiry_date) {
      updates.tokenExpiry = new Date(newTokens.expiry_date);
    }
    if (Object.keys(updates).length > 0) {
      User.findByIdAndUpdate(user._id, { $set: updates }).catch((err) => {
        console.error('[GmailSync] Failed to persist refreshed tokens:', err);
      });
    }
  });

  // Proactively refresh if token is expired or expiring within 60 seconds
  const isExpired =
    !user.tokenExpiry || user.tokenExpiry.getTime() <= Date.now() + 60_000;

  if (isExpired) {
    if (!decryptedRefreshToken) {
      await User.findByIdAndUpdate(user._id, { $set: { needsReauth: true } });
      throw new ReauthRequiredError(
        'Access token expired and no refresh token is stored. Please re-authorize Google.'
      );
    }

    try {
      const { credentials } = await oauth2Client.refreshAccessToken();
      oauth2Client.setCredentials(credentials);
      if (credentials.access_token) {
        await User.findByIdAndUpdate(user._id, {
          $set: {
            accessToken: encryptToken(credentials.access_token),
            ...(credentials.expiry_date
              ? { tokenExpiry: new Date(credentials.expiry_date) }
              : {}),
            needsReauth: false,
          },
        });
      }
    } catch (err) {
      if (isInvalidGrantError(err)) {
        await User.findByIdAndUpdate(user._id, { $set: { needsReauth: true } });
        throw new ReauthRequiredError();
      }
      if (isRateLimitError(err)) {
        throw new RateLimitError();
      }
      throw err;
    }
  }

  return google.gmail({ version: 'v1', auth: oauth2Client });
}

const inFlightSyncs = new Set<string>();

export async function syncUserBankEmails(
  userId: string,
  options: { incremental?: boolean } = {}
): Promise<SyncSummaryResult> {
  if (inFlightSyncs.has(userId)) {
    const existingUser = await User.findById(userId).select('lastSyncedAt').lean();
    return {
      newlyDetectedCount: 0,
      totalScanned: 0,
      skippedDuplicates: 0,
      ignoredCount: 0,
      unparsedCount: 0,
      lastSyncedAt: existingUser?.lastSyncedAt ?? new Date(),
    };
  }

  inFlightSyncs.add(userId);
  try {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found.');
    }

    const gmail = await getAuthorizedGmailClient(user);

    const afterClause =
      options.incremental && user.lastSyncedAt
        ? ` after:${Math.max(0, Math.floor(user.lastSyncedAt.getTime() / 1000) - 86400)}`
        : '';

    const messageIdSet = new Set<string>();

    try {
      for (const baseQuery of BANK_ALERT_GMAIL_QUERIES) {
        const q = `${baseQuery}${afterClause}`;
        let pageToken: string | undefined;
        do {
          const listResponse = await gmail.users.messages.list({
            userId: 'me',
            q,
            maxResults: 100,
            ...(pageToken ? { pageToken } : {}),
          });

          const msgs = listResponse.data.messages ?? [];
          for (const m of msgs) {
            if (m.id) {
              messageIdSet.add(m.id);
            }
          }
          pageToken = listResponse.data.nextPageToken ?? undefined;
        } while (pageToken && messageIdSet.size < 500);

        if (messageIdSet.size >= 500) break;
      }
    } catch (err) {
      if (isInsufficientScopeError(err)) {
        await User.findByIdAndUpdate(user._id, { $set: { needsReauth: true } });
        throw new ReauthRequiredError(
          'Gmail read-only permission was not granted. Click "Reconnect Google" and check the box to allow viewing your Gmail messages.'
        );
      }
      if (isInvalidGrantError(err)) {
        await User.findByIdAndUpdate(user._id, { $set: { needsReauth: true } });
        throw new ReauthRequiredError();
      }
      if (isRateLimitError(err)) {
        throw new RateLimitError();
      }
      throw err;
    }

    const messageIds = Array.from(messageIdSet);

    // Skip already-stored gmailMessageIds in a single query for efficiency
    const existingDocs = await Transaction.find({
      userId: user._id,
      gmailMessageId: { $in: messageIds },
    })
      .select('gmailMessageId')
      .lean();

    const existingMessageIds = new Set(existingDocs.map((d) => d.gmailMessageId));
    const pendingIds = messageIds.filter((id) => !existingMessageIds.has(id));

    let newlyDetectedCount = 0;
    let skippedDuplicates = messageIds.length - pendingIds.length;
    let ignoredCount = 0;
    let unparsedCount = 0;

    // Process in small paced batches to stay well within Gmail API per-minute quota
    const BATCH_SIZE = 4;
    const MAX_FETCH_PER_SYNC = 120;
    const idsToFetch = pendingIds.slice(0, MAX_FETCH_PER_SYNC);
    let hitRateLimit = false;

    for (let i = 0; i < idsToFetch.length; i += BATCH_SIZE) {
      if (hitRateLimit) break;
      const batch = idsToFetch.slice(i, i + BATCH_SIZE);

      const messages = await Promise.all(
        batch.map(async (id) => {
          try {
            const res = await gmail.users.messages.get({
              userId: 'me',
              id,
              format: 'full',
            });
            return res.data;
          } catch (err) {
            if (isInvalidGrantError(err)) {
              throw new ReauthRequiredError();
            }
            if (isRateLimitError(err)) {
              hitRateLimit = true;
              return null;
            }
            console.error(`[GmailSync] Failed to fetch message ${id}:`, err);
            return null;
          }
        })
      );

      if (i + BATCH_SIZE < idsToFetch.length && !hitRateLimit) {
        await sleep(250);
      }

      for (const msg of messages) {
        if (!msg?.id) continue;

        const headers = msg.payload?.headers;
        const from = getHeader(headers, 'From');
        const subject = getHeader(headers, 'Subject');
        const extracted = extractEmailBody(msg.payload);
        const bodyText = extracted.text || msg.snippet || '';
        const internalDateMs = msg.internalDate
          ? Number(msg.internalDate)
          : undefined;

        const parsed = parseBankEmail({
          gmailMessageId: msg.id,
          from,
          subject,
          body: bodyText,
          isHtml: extracted.isHtml,
          internalDateMs,
        });

        if (parsed.status === 'IGNORED') {
          ignoredCount += 1;
          continue;
        }

        if (parsed.status === 'UNPARSED') {
          unparsedCount += 1;
          console.warn('[GmailSync] Unparsed bank email:', {
            gmailMessageId: msg.id,
            from,
            subject,
            reason: parsed.reason,
            snippet: bodyText.slice(0, 160),
          });
          continue;
        }

        try {
          await Transaction.create({
            userId: user._id,
            source: 'GMAIL',
            ...parsed.transaction,
          });
          newlyDetectedCount += 1;
        } catch (err) {
          const mongoErr = err as { code?: number };
          if (mongoErr?.code === 11000) {
            // Duplicate gmailMessageId or duplicate utrNumber for this user
            skippedDuplicates += 1;
          } else {
            console.error(
              `[GmailSync] Failed saving transaction for message ${msg.id}:`,
              err
            );
          }
        }
      }
    }

    if (hitRateLimit && newlyDetectedCount === 0) {
      throw new RateLimitError();
    }

    const lastSyncedAt = new Date();
    await User.findByIdAndUpdate(user._id, {
      $set: { lastSyncedAt, needsReauth: false },
    });

    if (newlyDetectedCount > 0) {
      emitSmsWebhookEvent({
        userId: String(user._id),
        status: 'GMAIL_SYNCED',
        message: `Synced ${newlyDetectedCount} new debit${newlyDetectedCount === 1 ? '' : 's'} from Gmail.`,
        receivedAt: lastSyncedAt.toISOString(),
      });
    }

    return {
      newlyDetectedCount,
      totalScanned: messageIds.length,
      skippedDuplicates,
      ignoredCount,
      unparsedCount,
      lastSyncedAt,
    };
  } finally {
    inFlightSyncs.delete(userId);
  }
}

export function startGmailAutoSyncScheduler(intervalMs = 5 * 60 * 1000): void {
  const runCycle = async () => {
    try {
      const users = await User.find({
        needsReauth: false,
        refreshToken: { $exists: true, $ne: '' },
      })
        .select('_id email')
        .lean();

      for (const u of users) {
        try {
          const res = await syncUserBankEmails(String(u._id), { incremental: true });
          if (res.newlyDetectedCount > 0) {
            console.log(
              `[AutoSync] ${u.email}: +${res.newlyDetectedCount} new Gmail debit(s)`
            );
          }
        } catch (err) {
          if (err instanceof ReauthRequiredError) {
            console.warn(`[AutoSync] ${u.email} needs re-auth`);
          } else {
            console.error(`[AutoSync] Failed for ${u.email}:`, err);
          }
        }
      }
    } catch (err) {
      console.error('[AutoSync] Scheduler cycle failed:', err);
    }
  };

  // Run first incremental sync 20s after boot, then every intervalMs
  setTimeout(() => {
    void runCycle();
  }, 20_000);
  setInterval(() => {
    void runCycle();
  }, intervalMs);
}
