import mongoose from 'mongoose';
import { env } from '../config/env';
import { IAiMessage } from '../models/AiConversation';
import { PaymentMode, Transaction } from '../models/Transaction';
import { categorizeTransaction } from '../utils/categorizer';

export type AiContextWindow = '7' | '30' | '90' | 'all';

export interface AiConfigurationStatus {
  configured: boolean;
  provider: 'gemini';
  model: string;
  missingEnvVar: string | null;
}

export interface ContextTxnInput {
  amount: number;
  merchant: string;
  vpa?: string;
  paymentMode: PaymentMode;
  bankName: string;
  transactionDate: Date;
  rawSnippet?: string;
  source?: string;
}

export interface FinancialContextResult {
  summaryText: string;
  transactionCount: number;
  totalSpent: number;
  periodLabel: string;
}

export class AiServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = 'AiServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function formatIstDateTime(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

function getPeriodLabel(days: AiContextWindow): string {
  switch (days) {
    case '7':
      return 'Last 7 days';
    case '30':
      return 'Last 30 days';
    case '90':
      return 'Last 90 days';
    case 'all':
      return 'All time';
  }
}

export function getAiConfigurationStatus(
  apiKey = env.GEMINI_API_KEY,
  model = env.GEMINI_MODEL
): AiConfigurationStatus {
  const trimmedKey = apiKey.trim();
  const configured = Boolean(
    trimmedKey && !trimmedKey.startsWith('your-') && !trimmedKey.startsWith('replace-')
  );
  return {
    configured,
    provider: 'gemini',
    model,
    missingEnvVar: configured ? null : 'GEMINI_API_KEY',
  };
}

/**
 * Formats transaction records into a concise, deterministic financial briefing for the LLM.
 */
export function buildFinancialContextSummary(
  txns: ContextTxnInput[],
  days: AiContextWindow
): FinancialContextResult {
  const periodLabel = getPeriodLabel(days);
  if (txns.length === 0) {
    return {
      transactionCount: 0,
      totalSpent: 0,
      periodLabel,
      summaryText: `Period: ${periodLabel}\nTotal Debits: 0 transactions (₹0.00). No transactions recorded yet in this window.`,
    };
  }

  let totalSpent = 0;
  const categories = new Map<string, { total: number; count: number }>();
  const banks = new Map<string, { total: number; count: number }>();
  const modes = new Map<string, { total: number; count: number }>();
  const merchants = new Map<string, { name: string; total: number; count: number }>();

  for (const txn of txns) {
    totalSpent += txn.amount;
    const category = categorizeTransaction({
      merchant: txn.merchant,
      vpa: txn.vpa,
      paymentMode: txn.paymentMode,
      rawSnippet: txn.rawSnippet,
    });

    const cat = categories.get(category) ?? { total: 0, count: 0 };
    cat.total += txn.amount;
    cat.count += 1;
    categories.set(category, cat);

    const b = banks.get(txn.bankName) ?? { total: 0, count: 0 };
    b.total += txn.amount;
    b.count += 1;
    banks.set(txn.bankName, b);

    const m = modes.get(txn.paymentMode) ?? { total: 0, count: 0 };
    m.total += txn.amount;
    m.count += 1;
    modes.set(txn.paymentMode, m);

    const mKey = txn.merchant.trim().toLowerCase();
    const mEntry = merchants.get(mKey) ?? { name: txn.merchant, total: 0, count: 0 };
    mEntry.total += txn.amount;
    mEntry.count += 1;
    merchants.set(mKey, mEntry);
  }

  const avg = totalSpent / txns.length;
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const safeTotal = totalSpent > 0 ? totalSpent : 1;

  const topCategoriesText = Array.from(categories.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .map(
      ([name, stats]) =>
        `- ${name}: ₹${round2(stats.total).toLocaleString('en-IN')} (${round2((stats.total / safeTotal) * 100)}%, ${stats.count} txns)`
    )
    .join('\n');

  const bankText = Array.from(banks.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .map(
      ([name, stats]) =>
        `- ${name}: ₹${round2(stats.total).toLocaleString('en-IN')} (${stats.count} txns)`
    )
    .join('\n');

  const modeText = Array.from(modes.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .map(
      ([name, stats]) =>
        `- ${name}: ₹${round2(stats.total).toLocaleString('en-IN')} (${stats.count} txns)`
    )
    .join('\n');

  const topMerchantsText = Array.from(merchants.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 12)
    .map(
      (m, idx) =>
        `${idx + 1}. ${m.name}: ₹${round2(m.total).toLocaleString('en-IN')} (${m.count} payment${m.count === 1 ? '' : 's'})`
    )
    .join('\n');

  const recentLines = txns
    .slice(0, 30)
    .map(
      (t) =>
        `- ${formatIstDateTime(new Date(t.transactionDate))} | ₹${round2(t.amount).toLocaleString('en-IN')} | ${t.merchant}${t.vpa ? ` (${t.vpa})` : ''} | ${t.paymentMode} | ${t.bankName}`
    )
    .join('\n');

  const summaryText = [
    `Period: ${periodLabel} (${txns.length} debits)`,
    `Total Spent: ₹${round2(totalSpent).toLocaleString('en-IN')}`,
    `Average Debit: ₹${round2(avg).toLocaleString('en-IN')}`,
    '',
    'Spend by Category:',
    topCategoriesText,
    '',
    'Spend by Bank:',
    bankText,
    '',
    'Spend by Payment Mode:',
    modeText,
    '',
    'Top Payees / Merchants:',
    topMerchantsText,
    '',
    `Latest ${Math.min(30, txns.length)} Debits (newest first, IST):`,
    recentLines,
  ].join('\n');

  return {
    transactionCount: txns.length,
    totalSpent: round2(totalSpent),
    periodLabel,
    summaryText,
  };
}

export async function loadUserFinancialContext(
  userId: string,
  days: AiContextWindow
): Promise<FinancialContextResult> {
  const filter: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(userId),
  };

  if (days !== 'all') {
    const numericDays = Number.parseInt(days, 10);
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

  const txns = await Transaction.find(filter)
    .sort({ transactionDate: -1 })
    .select('amount merchant vpa paymentMode bankName transactionDate rawSnippet source')
    .lean();

  return buildFinancialContextSummary(txns as ContextTxnInput[], days);
}

/**
 * Converts stored conversation turns into Gemini-compatible alternating user/model turns.
 */
export function normalizeHistoryForGemini(
  history: Pick<IAiMessage, 'role' | 'content'>[],
  maxTurns = 12
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  return history
    .filter((m) => m.content.trim().length > 0)
    .slice(-maxTurns)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.trim() }],
    }));
}

interface GeminiCandidatePart {
  text?: string;
}

interface GeminiApiResponse {
  candidates?: Array<{
    content?: { parts?: GeminiCandidatePart[] };
    finishReason?: string;
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  error?: {
    message?: string;
    status?: string;
  };
}

/**
 * Extracts non-empty assistant text from a Gemini API response payload.
 */
export function extractGeminiReplyText(payload: GeminiApiResponse): string {
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const joined = parts
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('')
    .trim();
  return joined;
}

export async function generateFinancialInsight(params: {
  userId: string;
  message: string;
  days: AiContextWindow;
  history: Pick<IAiMessage, 'role' | 'content'>[];
}): Promise<{ reply: string; context: FinancialContextResult }> {
  const status = getAiConfigurationStatus();
  if (!status.configured) {
    throw new AiServiceError(
      'AI_NOT_CONFIGURED',
      'Gemini AI assistant is not configured yet. Add GEMINI_API_KEY to server/.env and restart the server.',
      503
    );
  }

  const context = await loadUserFinancialContext(params.userId, params.days);

  const systemInstruction = [
    'You are DebitTrack AI, a concise, accurate personal spending analyst for Indian bank & UPI debits.',
    'Rules:',
    '1. Ground every amount, merchant, bank, and date strictly in the Verified Transaction Context provided below. Never invent transactions.',
    '2. If the user asks about a merchant, timeframe, or pattern not present in the context, state clearly what is missing or suggest broadening the date window (e.g. All time).',
    '3. Format INR amounts clearly using ₹ (e.g. ₹1,450.50).',
    '4. Be clear, direct, and easy to scan—use short paragraphs and concise bullet points instead of filler.',
    '',
    'Verified Transaction Context:',
    context.summaryText,
  ].join('\n');

  const contents = [
    ...normalizeHistoryForGemini(params.history),
    {
      role: 'user' as const,
      parts: [{ text: params.message.trim() }],
    },
  ];

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    status.model
  )}:generateContent`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY.trim(),
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 1024,
        },
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as GeminiApiResponse;

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new AiServiceError(
          'AI_AUTH_FAILED',
          'The server GEMINI_API_KEY was rejected by Google Gemini. Check that the key is valid and enabled.',
          502
        );
      }
      if (response.status === 429) {
        throw new AiServiceError(
          'AI_RATE_LIMITED',
          'Gemini API rate limit reached. Please wait a moment and retry.',
          429
        );
      }
      throw new AiServiceError(
        'AI_PROVIDER_ERROR',
        data.error?.message || `Gemini API returned HTTP ${response.status}.`,
        502
      );
    }

    const reply = extractGeminiReplyText(data);
    if (!reply) {
      const reason =
        data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason;
      throw new AiServiceError(
        'AI_EMPTY_RESPONSE',
        reason
          ? `The AI returned an empty response (${reason}). Try rephrasing your question.`
          : 'The AI returned an empty response. Please try again.',
        502
      );
    }

    return { reply, context };
  } catch (err) {
    if (err instanceof AiServiceError) {
      throw err;
    }
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new AiServiceError(
        'AI_TIMEOUT',
        'AI response timed out after 25 seconds. Please try again.',
        504
      );
    }
    throw new AiServiceError(
      'AI_NETWORK_ERROR',
      'Unable to reach the Gemini AI service right now. Check server network access and retry.',
      502
    );
  } finally {
    clearTimeout(timeout);
  }
}
