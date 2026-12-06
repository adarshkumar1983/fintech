import { PaymentMode } from '../models/Transaction';

export type SpendCategory =
  | 'Food & Dining'
  | 'Credit Card & Bills'
  | 'Subscriptions & Digital'
  | 'Shopping & Retail'
  | 'Travel & Fuel'
  | 'People & P2P Transfers'
  | 'Other';

const CATEGORY_RULES: Array<{ category: SpendCategory; pattern: RegExp }> = [
  {
    category: 'Subscriptions & Digital',
    pattern:
      /\b(?:apple\s*media|itunes|app\s*store|icloud|netflix|spotify|youtube|google\s*(?:play|one|workspace)|amazon\s*prime|hotstar|disney|sonyliv|zee5|openai|chatgpt|claude|adobe|microsoft|canva|linkedin|audible)\b/i,
  },
  {
    category: 'Credit Card & Bills',
    pattern:
      /\b(?:cred|supercard|credit\s*card|card\s*repayment|repayment|bill\s*pay|electricity|bescom|tata\s*power|adani|mahavitaran|broadband|wifi|airtel|jio|vodafone|vi\s+postpaid|bsnl|recharge|dth|tatasky|tata\s*play|gas|igl|mgl|water\s*bill|insurance|lic|emi|loan|rent)\b/i,
  },
  {
    category: 'Food & Dining',
    pattern:
      /\b(?:swiggy|zomato|blinkit|zepto|instamart|bbnow|bigbasket|big\s*basket|dunzo|eatsure|dominos|pizza|burger|kfc|mcdonald|starbucks|cafe|coffee|chai|tea|bakery|sweet|restaur|hotel|dhaba|tandoori|biryani|break\s*point|kitchen|foods?|dineout|barbeque)\b/i,
  },
  {
    category: 'Travel & Fuel',
    pattern:
      /\b(?:uber|ola|rapido|namma\s*yatri|indrive|irctc|railway|indigo|air\s*india|vistara|spicejet|akasa|makemytrip|goibibo|cleartrip|redbus|abhibus|metro|fastag|toll|petrol|diesel|fuel|hpcl|bpcl|iocl|indian\s*oil|bharat\s*petroleum|shell|nayara|parking)\b/i,
  },
  {
    category: 'Shopping & Retail',
    pattern:
      /\b(?:amazon|flipkart|myntra|nykaa|ajio|meesho|tatacliq|croma|reliance\s*(?:digital|smart|retail)|dmart|d-mart|decathlon|ikea|lenskart|firstcry|zudio|westside|pantaloons|trends|uniqlo|zara|h&m|store|mart|supermarket|pharma|apollo|1mg|pharmeasy|medplus)\b/i,
  },
];

const PERSON_VPA_OR_NAME_PATTERN =
  /(?:^[a-z0-9._-]*\d{6,}@|^(?:mr|ms|mrs|shri)\b|\b(?:kumar|singh|verma|sharma|gupta|patel|yadav|mishra|khan|ahmed|das|roy|nair|iyer|reddy|rao|jain|agarwal|joshi|mehta|kapoor|malhotra|bhat|chauhan|tiwari|pandey)\b)/i;

/**
 * Classifies a debit transaction into a human-friendly spend category.
 */
export function categorizeTransaction(params: {
  merchant: string;
  vpa?: string;
  paymentMode?: PaymentMode;
  rawSnippet?: string;
}): SpendCategory {
  const combined = `${params.merchant} ${params.vpa ?? ''} ${params.rawSnippet ?? ''}`;

  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(combined)) {
      return rule.category;
    }
  }

  const merchantText = params.merchant.trim();
  if (
    PERSON_VPA_OR_NAME_PATTERN.test(`${merchantText} ${params.vpa ?? ''}`) ||
    (params.paymentMode === 'UPI' &&
      /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}$/.test(merchantText)) ||
    /^[A-Z]{2,}(?:\s+[A-Z]{2,}){1,2}$/.test(merchantText)
  ) {
    if (!/\b(?:pvt|ltd|llp|inc|services|solutions|technologies|enterprises|mart|store|india|bank)\b/i.test(merchantText)) {
      return 'People & P2P Transfers';
    }
  }

  return 'Other';
}
