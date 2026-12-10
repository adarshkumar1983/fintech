import { PaymentMode } from '../models/Transaction';
import { INDIAN_BANKS } from './banks';

export interface RawBankEmail {
  gmailMessageId: string;
  from: string;
  subject: string;
  body: string;
  isHtml?: boolean;
  internalDateMs?: number;
}

export interface ParsedDebitTransaction {
  gmailMessageId: string;
  amount: number;
  currency: 'INR';
  transactionType: 'DEBIT';
  paymentMode: PaymentMode;
  merchant: string;
  vpa?: string;
  utrNumber?: string;
  bankName: string;
  accountLast4?: string;
  transactionDate: Date;
  rawSubject: string;
  rawSnippet: string;
}

export type ParseResult =
  | {
      status: 'PARSED';
      transaction: ParsedDebitTransaction;
    }
  | {
      status: 'IGNORED';
      reason: 'OTP' | 'PROMOTIONAL' | 'CREDIT_ALERT' | 'NON_TRANSACTION';
    }
  | {
      status: 'UNPARSED';
      reason: string;
    };

const HTML_ENTITY_MAP: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&#8377;': '₹',
  '&#x20b9;': '₹',
  '&rupee;': '₹',
};

/**
 * Strips HTML tags, script/style blocks, and decodes common HTML entities.
 */
export function stripHtml(html: string): string {
  if (!html) return '';

  let text = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(?:br|\/p|\/div|\/tr|\/td|\/th|\/li|\/h[1-6])\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  text = text.replace(/&(nbsp|amp|lt|gt|quot|apos|#39|#8377|#x20b9|rupee);/gi, (match) => {
    const key = match.toLowerCase();
    return HTML_ENTITY_MAP[key] ?? ' ';
  });

  text = text.replace(/&#(\d+);/g, (_m, code) => {
    const num = Number(code);
    return Number.isFinite(num) ? String.fromCharCode(num) : ' ';
  });

  return text.replace(/\s+/g, ' ').trim();
}

export function normalizeEmailText(input: string, isHtml = false): string {
  const plain = isHtml || /<[a-z][\s\S]*>/i.test(input) ? stripHtml(input) : input;
  return plain.replace(/\s+/g, ' ').trim();
}

export function inferBankName(from: string, subject = '', body = ''): string {
  for (const bank of INDIAN_BANKS) {
    if (bank.matchPattern.test(from)) {
      return bank.name;
    }
  }

  // Prefer the source account/card phrase ("from HSBC account", "your Kotak Bank A/c")
  // before general body text so a payee bank name (e.g. "to Utkarsh Small Finance") doesn't win.
  const sourcePhrases = body.match(
    /(?:(?:from|your)\s+[A-Za-z0-9 &.-]{2,40}?\s+(?:bank\s+)?(?:a\/c|acct|account|card)|[A-Za-z0-9 &.-]{2,35}\s+(?:bank\s+)?(?:a\/c|acct|account|card)\s*(?:no\.?|ending|xx+|\*+|[x*\d]{4}))/gi
  );
  if (sourcePhrases) {
    const joinedSources = sourcePhrases.join(' ');
    for (const bank of INDIAN_BANKS) {
      if (bank.matchPattern.test(joinedSources)) {
        return bank.name;
      }
    }
  }

  const fallbackSource = `${subject} ${body}`;
  for (const bank of INDIAN_BANKS) {
    if (bank.matchPattern.test(fallbackSource)) {
      return bank.name;
    }
  }
  return 'Other Bank';
}

const OTP_PATTERN =
  /\b(?:is\s+(?:your|the)\s+otp|otp\s+(?:is|for|to)|one[\s-]?time\s+password|verification\s+code|login\s+otp|mpin|do\s+not\s+share\s+(?:this\s+)?otp)\b/i;

const PROMO_PATTERN =
  /\b(?:pre-approved|lifetime\s+free|joining\s*(?:&|and)?\s*annual\s*fee|reward\s*points?|every\s*(?:rs\.?|inr|₹)\s*\d+\s*spent|can\s+be\s+approved|has\s+been\s+approved|limit\s+has\s+been\s+increased|card\s+application|complete\s+digital\s+process|apply\s+now|apply\s+card|select\s+best\s+card|surcharge\s+waiver|loan\s+offer|exclusive\s+offer|credit\s+limit\s+increase|upgrade\s+your\s+card|flat\s+\d+%\s+off|win\s+rewards|cashback\s+offer|click\s+here\s+to\s+avail|sole\s+discretion\s+of|mark\s+as\s+not\s+spam|revised\s+tax\s+collection|tax\s+collected\s+at\s+source|liberali[sz]ed\s+remittance|investment\s+weekly|complimentary\s+.*?\bmembership|life\s+cover|health\s+cover|pvr\s+inox|dining\s+delights|unsubscribe)\b/i;

const DEBIT_INDICATOR_PATTERN =
  /(?:\b(?:has\s+been\s+|is\s+)?debited\b|\bdebit\s+of\s+(?:rs\.?|inr|₹)|\bdeducted\s+(?:from|by|for)\b|\bwithdrawn\b|\bsent\s+(?:rs\.?|inr|₹)|\b(?:is|was|has\s+been)\s+paid\b|\bpaid\s+(?:via|to|at|from|for|rs\.?|inr|₹)|\b(?:upi\s+)?payment\s+of\s+(?:rs\.?|inr|₹)|\btransferred\s+(?:rs\.?|inr|₹)|\bpurchase\s+of\b|\b(?:is|was|has\s+been)\s+used\s+(?:for|at)\b|\b(?:has\s+been\s+|was\s+)?charged\s+(?:to|on|at)\s+(?:your\s+)?(?:card|a\/c|account)\b|\bspent\s+(?:at|using\s+(?:your\s+)?[\w\s]*card|on\s+(?:your\s+)?[\w\s]*card)\b|(?:rs\.?|inr|₹)\s*[0-9,]+(?:\.\d{1,2})?\s+spent\s+(?:using|on|at)\b|\bthank\s+you\s+for\s+using\s+your\s+[\w\s]*card\b|a\/c\s*[x*\d]+[\s-]*debited|debited\s+(?:by|for|with|from))/i;

const PENDING_REQUEST_PATTERN =
  /\b(?:has\s+requested\s+money|collect\s+request|payment\s+request|on\s+approving\s+(?:the\s+)?request|will\s+be\s+debited|auto-?debit\s+scheduled|is\s+scheduled\s+(?:on|for)|ensure\s+sufficient\s+balance|mandate\s+(?:created|registered|approved|modified|revok(?:ed|ation)|revocat(?:ed|ion)|cancel(?:led|ed|lation)?|paus(?:ed|e)|suspend(?:ed)?)|upcoming\s+(?:auto-?pay|debit)|due\s+on)\b/i;

const STRICT_TXN_PROOF_PATTERN =
  /(?:\b(?:has\s+been\s+|is\s+)?debited\s+(?:from|with|by|for)\b|\bsent\s+(?:rs\.?|inr|₹)\s*[0-9,]+|\bupi\s*(?:transaction\s*)?ref|\butr\b|\bavl\s*bal\b|\bavailable\s+balance\b|(?:thank\s+you\s+for\s+using\s+your\s+[\w\s]*card|card\s*(?:ending|xx+|no\.?)\s*\d{4}.*?(?:rs\.?|inr|₹)\s*[0-9,]+))/i;

const CREDIT_ONLY_PATTERN =
  /(?:\b(?:is|has\s+been)\s+credited\b|\bcredited\s+(?:to|in)\s+(?:your\s+)?(?:a\/c|account|card)\b|\bcredited\s+with\b|\bdeposited\s+(?:in|to)\b|\breceived\s+(?:in|into)\s+(?:your\s+)?(?:a\/c|account)\b|\brefund\s+(?:of|processed|credited)\b)/i;

/**
 * Extracts INR amount from text. Handles Rs., Rs, INR, ₹, commas, and decimals.
 */
export function extractAmount(text: string): number | null {
  const contextualPatterns = [
    /(?:debited|debit|deducted|spent|withdrawn|sent|paid|payment|transferred|used|charged|txn|transaction)(?:\s+(?:of|by|for|with|amount))?\s*(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.\d{1,2})?)/i,
    /(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.\d{1,2})?)\s*(?:has\s+been\s+|is\s+)?(?:debited|deducted|spent|withdrawn|sent|paid)/i,
    /(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.\d{1,2})?)/i,
    /(?:debited|deducted|spent|withdrawn)\s+(?:by|for|of)\s+([0-9,]+(?:\.\d{1,2})?)\b/i,
  ];

  for (const regex of contextualPatterns) {
    const match = text.match(regex);
    if (match?.[1]) {
      const cleaned = match[1].replace(/,/g, '');
      const parsed = Number.parseFloat(cleaned);
      if (Number.isFinite(parsed) && parsed > 0) {
        return Math.round(parsed * 100) / 100;
      }
    }
  }

  return null;
}

export function detectPaymentMode(text: string): PaymentMode {
  if (
    /\b(?:upi|vpa)\b/i.test(text) ||
    /[a-z0-9._-]+@(?:ok\w+|ybl|ibl|axl|paytm|upi|hdfcbank|icici|sbi|axisbank|kotak|indus|fbl|jupiteraxis|apl)\b(?![.\w])/i.test(
      text
    )
  ) {
    return 'UPI';
  }

  if (/\b(?:credit\s*card|debit\s*card|card\s*(?:no\.?|ending|xx|\*+\d{4})|pos\s+txn|atm)\b/i.test(text)) {
    return 'Card';
  }

  if (/\b(?:neft|imps|rtgs)\b/i.test(text)) {
    return 'NEFT/IMPS';
  }

  return 'Bank Transfer';
}

/**
 * Extracts 12-digit UPI reference / UTR number (or alphanumeric NEFT/IMPS reference if 12-digit not present).
 */
export function extractUtrNumber(text: string): string | undefined {
  const twelveDigitPatterns = [
    /(?:utr(?:\s*(?:no\.?|number|#|:))?|upi\s*(?:transaction\s*)?ref(?:erence)?(?:\s*(?:no\.?|number|#|:))?|ref(?:erence)?\s*(?:no\.?|number|#|:)?|rrn(?:\s*(?:no\.?|#|:))?)\s*(?:is\s*)?[:\-]?\s*(\d{12})\b/i,
    /\bUPI\s*[:\-]\s*(\d{12})\b/i,
    /\bUPI\/(?:P2[AM]\/)?(\d{12})\b/i,
    /\bUPI\/[A-Za-z0-9._\s-]+\/(\d{12})\b/i,
    /\b(?:ref\s*no\.?|refno|utr)\s*[:\-]?\s*(\d{12})\b/i,
  ];

  for (const regex of twelveDigitPatterns) {
    const match = text.match(regex);
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  // Fallback for NEFT/IMPS alphanumeric UTR (e.g. HDFCN24315123456)
  const neftImpsMatch = text.match(
    /\b(?:utr|imps\s*ref(?:\s*no\.?)?|neft\s*ref(?:\s*no\.?)?)\s*[:\-]?\s*([A-Z0-9]{10,22})\b/i
  );
  if (neftImpsMatch?.[1] && /\d/.test(neftImpsMatch[1])) {
    return neftImpsMatch[1].trim();
  }

  return undefined;
}

export function extractAccountLast4(text: string): string | undefined {
  const match = text.match(
    /(?:a\/c|acct|account|card)(?:\s*(?:no\.?|ending|number))?\s*(?:xx+|x+|\*+|-|\s)*(\d{4})\b/i
  );
  return match?.[1];
}

const NON_VPA_EMAIL_DOMAINS = /\.(?:com|net|org|in|co\.in|edu|gov|io|info|biz)$/i;

export function extractVpa(text: string): string | undefined {
  const vpaMatch = text.match(
    /(?:\bVPA\b\s*[:\-]?\s*|\bto\s+)([a-z0-9._-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*)/i
  );
  if (vpaMatch?.[1] && !NON_VPA_EMAIL_DOMAINS.test(vpaMatch[1])) {
    return vpaMatch[1].toLowerCase();
  }

  const handleMatch = text.match(
    /\b([a-z0-9._-]+@(?:ok\w+|ybl|ibl|axl|paytm|upi|hdfcbank|icici|sbi|axisbank|kotak|indus|fbl|jupiteraxis|apl|payzapp|pingpay|icicipay))\b(?![.\w])/i
  );
  return handleMatch?.[1]?.toLowerCase();
}

function cleanMerchantName(raw: string): string {
  return raw
    .replace(/\b(?:on|dated?|ref(?:\s*no\.?)?|utr|upi|avl\s*bal|available\s*balance|not\s*you|if\s*not|your\s*a\/c|for\s*any|call\s*\d+)\b[\s\S]*$/i, '')
    .replace(/^[\s:,\-–—/()]+|[\s:,\-–—/().]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts merchant or payee name from Indian bank transaction alert text.
 */
export function extractMerchant(text: string, vpa?: string): string {
  // 1a. ICICI / Axis slash-delimited UPI Info format: Info: UPI/412345678901/Swiggy or UPI/P2M/412345678901/Zomato
  const upiSlashMatch = text.match(
    /\bUPI\/(?:P2[AM]\/)?(?:\d{12}\/)?([A-Za-z0-9 .&'@_-]{2,50})(?:\/|\s|$|\.)/i
  );
  if (upiSlashMatch?.[1] && !/^\d{10,}$/.test(upiSlashMatch[1].trim())) {
    const cleaned = cleanMerchantName(upiSlashMatch[1]);
    if (cleaned.length >= 2) return cleaned;
  }

  // 1b. ICICI hyphen-delimited UPI Info format: Info: UPI-699003578740-TANDOORI
  const upiHyphenMatch = text.match(
    /\bUPI-(?:P2[AM]-)?\d{12}-([A-Za-z0-9 .&'@_]{2,50}?)(?=[-\/.,;]|$)/i
  );
  if (upiHyphenMatch?.[1]) {
    const cleaned = cleanMerchantName(upiHyphenMatch[1]);
    if (cleaned.length >= 2) return cleaned;
  }

  // 2. HDFC / Bank format: "to VPA user@bank Merchant Name on ..."
  const vpaWithNameMatch = text.match(
    /\bVPA\s+[a-z0-9._-]+@[a-z0-9.-]+\s*\(?([A-Za-z0-9 .&'_-]{2,60})\)?(?=\s+(?:on\b|ref\b|utr\b|\d{2}[-/]\d{2})|[.,]|$)/i
  );
  if (vpaWithNameMatch?.[1]) {
    const cleaned = cleanMerchantName(vpaWithNameMatch[1]);
    if (cleaned.length >= 2) return cleaned;
  }

  // 3. ICICI SMS semicolon format: "; RAHUL VERMA credited"
  const semiCreditedMatch = text.match(
    /;\s*([A-Za-z0-9 .&'_-]{2,50}?)\s+credited\b/i
  );
  if (semiCreditedMatch?.[1]) {
    const cleaned = cleanMerchantName(semiCreditedMatch[1]);
    if (cleaned.length >= 2) return cleaned;
  }

  // 4. Generic keyword extraction: towards / at / to / trf to
  const keywordPatterns = [
    /\btowards\s+([A-Za-z0-9 .&'@_*-]{2,60}?)(?=\s+(?:on\b|ref\b|refno\b|utr\b|via\b|using\b|dated\b|from\b|\d{2}[-/]\d{2})|[.,;]|$)/i,
    /\bat\s+([A-Za-z0-9 .&'@_*-]{2,60}?)(?=\s+(?:on\b|ref\b|refno\b|utr\b|via\b|using\b|dated\b|from\b|\d{2}[-/]\d{2})|[.,;]|$)/i,
    /\b(?:transfer\s+to|trf\s+to|paid\s+to|credited\s+to|sent\s+to|to)\s+(?:VPA\s+)?([A-Za-z0-9 .&'@_*-]{2,60}?)(?=\s+(?:on\b|ref\b|refno\b|utr\b|via\b|using\b|dated\b|from\b|\d{2}[-/]\d{2})|[.,;]|$)/i,
  ];

  for (const regex of keywordPatterns) {
    const match = text.match(regex);
    if (match?.[1]) {
      const candidate = cleanMerchantName(match[1]);
      const matchStart = match.index ?? 0;
      const beforeMatch = text.slice(Math.max(0, matchStart - 16), matchStart);
      const isNonPayeeToPhrase =
        /\b(?:write|reply|respond|report|refer|login|log\s*in|due|subject|unable)\s*$/i.test(
          beforeMatch
        );
      const afterMatch = text.slice(matchStart + match[0].length);
      const trailingTld = candidate.includes('@')
        ? afterMatch.match(/^\.[a-z]{2,}(?:\.[a-z]{2,})?/i)?.[0] ?? ''
        : '';
      const fullTokenIfEmail = `${candidate}${trailingTld}`;

      if (
        !isNonPayeeToPhrase &&
        !NON_VPA_EMAIL_DOMAINS.test(fullTokenIfEmail) &&
        !/^(?:support|care|customercare|helpdesk|alerts?|noreply|no-reply)@/i.test(
          fullTokenIfEmail
        ) &&
        candidate.length >= 2 &&
        !/^(?:your|the|a\/c|account|bank|card|upi|vpa|customer|user|cardmember|cardholder|member|self|beneficiary|recipient)$/i.test(
          candidate
        )
      ) {
        return candidate;
      }
    }
  }

  if (vpa) {
    return vpa;
  }

  return 'Unknown Merchant';
}

/**
 * Parses a raw bank alert email into a normalized DEBIT transaction or an IGNORED/UNPARSED status.
 */
export function parseBankEmail(email: RawBankEmail): ParseResult {
  const normalizedBody = normalizeEmailText(email.body, email.isHtml);
  const combinedText = `${email.subject} ${normalizedBody}`.replace(/\s+/g, ' ').trim();

  if (!combinedText) {
    return { status: 'UNPARSED', reason: 'Empty email content' };
  }

  if (OTP_PATTERN.test(combinedText) && !/\bhas\s+been\s+debited\b/i.test(combinedText)) {
    return { status: 'IGNORED', reason: 'OTP' };
  }

  if (PROMO_PATTERN.test(combinedText) && !STRICT_TXN_PROOF_PATTERN.test(combinedText)) {
    return { status: 'IGNORED', reason: 'PROMOTIONAL' };
  }

  // Ignore newsletter / article questions like "Rs 147 deducted from your SBI account? Here's why"
  if (/\?\s*here[’']?s\s+why\b/i.test(combinedText)) {
    return { status: 'IGNORED', reason: 'NON_TRANSACTION' };
  }

  // Ignore pending UPI collect / payment requests ("will be debited on approving")
  if (PENDING_REQUEST_PATTERN.test(combinedText)) {
    return { status: 'IGNORED', reason: 'NON_TRANSACTION' };
  }

  const hasDebitIndicator = DEBIT_INDICATOR_PATTERN.test(combinedText);
  const isCreditOnly = CREDIT_ONLY_PATTERN.test(combinedText) && !hasDebitIndicator;

  if (isCreditOnly) {
    return { status: 'IGNORED', reason: 'CREDIT_ALERT' };
  }

  if (!hasDebitIndicator) {
    return { status: 'IGNORED', reason: 'NON_TRANSACTION' };
  }

  const amount = extractAmount(combinedText);
  if (amount === null) {
    return {
      status: 'UNPARSED',
      reason: 'Debit indicator detected, but amount could not be extracted',
    };
  }

  const bankName = inferBankName(email.from, email.subject, normalizedBody);
  const paymentMode = detectPaymentMode(combinedText);
  const vpa = extractVpa(combinedText);
  const utrNumber = extractUtrNumber(combinedText);
  const accountLast4 = extractAccountLast4(combinedText);
  const merchant = extractMerchant(combinedText, vpa);
  const transactionDate = email.internalDateMs
    ? new Date(email.internalDateMs)
    : new Date();

  return {
    status: 'PARSED',
    transaction: {
      gmailMessageId: email.gmailMessageId,
      amount,
      currency: 'INR',
      transactionType: 'DEBIT',
      paymentMode,
      merchant,
      ...(vpa ? { vpa } : {}),
      ...(utrNumber ? { utrNumber } : {}),
      bankName,
      ...(accountLast4 ? { accountLast4 } : {}),
      transactionDate,
      rawSubject: email.subject,
      rawSnippet: normalizedBody.slice(0, 240),
    },
  };
}
