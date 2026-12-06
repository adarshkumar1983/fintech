import crypto from 'crypto';
import { ITransaction, Transaction } from '../models/Transaction';
import { IUser, User } from '../models/User';
import { decryptToken, encryptToken } from '../utils/crypto';
import { parseBankEmail } from '../utils/emailParser';

export function hashIngestToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function generateAndSaveSmsToken(userId: string): Promise<string> {
  const token = `dt_sms_${crypto.randomBytes(24).toString('hex')}`;
  await User.findByIdAndUpdate(userId, {
    $set: {
      smsIngestToken: encryptToken(token),
      smsIngestTokenHash: hashIngestToken(token),
    },
  });
  return token;
}

export async function getOrCreateSmsToken(userId: string): Promise<string> {
  const user = await User.findById(userId).select('smsIngestToken');
  if (!user) {
    throw new Error('User not found.');
  }

  if (user.smsIngestToken) {
    try {
      return decryptToken(user.smsIngestToken);
    } catch {
      // If encryption key changed, regenerate cleanly
    }
  }

  return generateAndSaveSmsToken(userId);
}

export async function findUserBySmsToken(token: string): Promise<IUser | null> {
  if (!token || !token.startsWith('dt_sms_')) {
    return null;
  }
  return User.findOne({ smsIngestTokenHash: hashIngestToken(token) });
}

function resolveTimestampMs(receivedAt?: string | number): number {
  if (typeof receivedAt === 'number' && Number.isFinite(receivedAt)) {
    return receivedAt < 1e12 ? receivedAt * 1000 : receivedAt;
  }
  if (typeof receivedAt === 'string' && receivedAt.trim()) {
    const asNum = Number(receivedAt);
    if (Number.isFinite(asNum)) {
      return asNum < 1e12 ? asNum * 1000 : asNum;
    }
    const parsedDate = Date.parse(receivedAt);
    if (!Number.isNaN(parsedDate)) {
      return parsedDate;
    }
  }
  return Date.now();
}

export interface SmsIngestResult {
  status: 'CREATED' | 'DUPLICATE' | 'IGNORED' | 'UNPARSED';
  message: string;
  transaction?: ITransaction;
  reason?: string;
}

export async function ingestSmsForUser(params: {
  userId: string;
  body: string;
  sender?: string;
  receivedAt?: string | number;
  source: 'SMS_WEBHOOK' | 'SMS_MANUAL';
}): Promise<SmsIngestResult> {
  const trimmedBody = params.body.trim();
  const sender = (params.sender ?? '').trim();

  const syntheticId = `sms-${crypto
    .createHash('sha256')
    .update(`${params.userId}:${sender}:${trimmedBody}`)
    .digest('hex')
    .slice(0, 24)}`;

  const parsed = parseBankEmail({
    gmailMessageId: syntheticId,
    from: sender || 'SMS Alert',
    subject: 'Bank SMS Alert',
    body: trimmedBody,
    internalDateMs: resolveTimestampMs(params.receivedAt),
  });

  if (parsed.status === 'IGNORED') {
    return {
      status: 'IGNORED',
      reason: parsed.reason,
      message: `Ignored non-debit SMS (${parsed.reason}).`,
    };
  }

  if (parsed.status === 'UNPARSED') {
    return {
      status: 'UNPARSED',
      reason: parsed.reason,
      message: `Could not extract debit amount from SMS: ${parsed.reason}.`,
    };
  }

  try {
    const created = await Transaction.create({
      userId: params.userId,
      source: params.source,
      ...parsed.transaction,
    });

    return {
      status: 'CREATED',
      transaction: created,
      message: `Recorded ${parsed.transaction.bankName} debit of ₹${parsed.transaction.amount.toLocaleString('en-IN')}.`,
    };
  } catch (err) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return {
        status: 'DUPLICATE',
        message: 'Transaction already exists (matched by UTR or message).',
      };
    }
    throw err;
  }
}
