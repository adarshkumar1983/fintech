export type PaymentMode = 'UPI' | 'Card' | 'NEFT/IMPS' | 'Bank Transfer';
export type TransactionSource = 'GMAIL' | 'SMS_WEBHOOK' | 'SMS_MANUAL';

export interface UserProfile {
  id: string;
  googleId: string;
  email: string;
  name: string;
  picture?: string;
  needsReauth: boolean;
  lastSyncedAt: string | null;
}

export interface TransactionItem {
  _id: string;
  gmailMessageId: string;
  source?: TransactionSource;
  amount: number;
  currency: string;
  transactionType: 'DEBIT';
  paymentMode: PaymentMode;
  merchant: string;
  vpa?: string;
  utrNumber?: string;
  bankName: string;
  accountLast4?: string;
  transactionDate: string;
  rawSubject?: string;
  rawSnippet?: string;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
}

export interface TransactionsResponse {
  transactions: TransactionItem[];
  pagination: PaginationInfo;
  availableBanks: string[];
}

export interface BankBreakdown {
  bankName: string;
  totalAmount: number;
  count: number;
}

export interface MerchantBreakdown {
  merchant: string;
  totalAmount: number;
  count: number;
}

export interface TransactionSummary {
  totalToday: number;
  countToday: number;
  totalThisWeek: number;
  countThisWeek: number;
  totalThisMonth: number;
  countThisMonth: number;
  totalAllTime: number;
  totalCount: number;
  lastSyncedAt: string | null;
  needsReauth: boolean;
  byBank: BankBreakdown[];
  topMerchants: MerchantBreakdown[];
}

export interface SyncResponse {
  message: string;
  newlyDetectedCount: number;
  totalScanned: number;
  skippedDuplicates: number;
  ignoredCount: number;
  unparsedCount: number;
  lastSyncedAt: string;
}

export type BankCategory =
  | 'Private Sector'
  | 'Public Sector'
  | 'Small Finance'
  | 'Payments Bank'
  | 'Foreign Bank'
  | 'Co-operative / Neo-Bank';

export interface BankDirectoryItem {
  name: string;
  shortName: string;
  category: BankCategory;
  senderKeywords: string[];
  transactionCount: number;
  totalAmount: number;
}

export interface BanksResponse {
  banks: BankDirectoryItem[];
  totalSupported: number;
}

export interface LastSmsWebhookInfo {
  receivedAt: string;
  status: string;
  message: string;
  sender?: string;
  preview?: string;
}

export interface SmsConfigResponse {
  ingestToken: string;
  webhookUrl: string;
  lanWebhookUrl: string;
  lastSmsWebhook?: LastSmsWebhookInfo | null;
  shortcutSigningSupported?: boolean;
}

export interface SmsIngestResponse {
  status: 'CREATED' | 'DUPLICATE' | 'IGNORED' | 'UNPARSED';
  message: string;
  reason?: string;
  transaction?: TransactionItem;
}

export type AnalyticsDaysOption = '7' | '30' | '90' | 'all';

export interface AnalyticsOverview {
  totalSpent: number;
  transactionCount: number;
  averageSpend: number;
  uniqueMerchants: number;
  maxTransaction: {
    amount: number;
    merchant: string;
    bankName: string;
    transactionDate: string;
  } | null;
}

export interface AnalyticsDailyPoint {
  date: string;
  label: string;
  totalAmount: number;
  count: number;
}

export interface AnalyticsCategoryItem {
  category: string;
  totalAmount: number;
  count: number;
  percentage: number;
}

export interface AnalyticsBankItem {
  bankName: string;
  totalAmount: number;
  count: number;
  percentage: number;
}

export interface AnalyticsModeItem {
  paymentMode: PaymentMode;
  totalAmount: number;
  count: number;
  percentage: number;
}

export interface AnalyticsBucketItem {
  label: string;
  totalAmount: number;
  count: number;
}

export interface AnalyticsMerchantItem {
  merchant: string;
  category: string;
  bankName: string;
  totalAmount: number;
  count: number;
  lastDate: string;
  percentage: number;
}

export interface TransactionAnalytics {
  overview: AnalyticsOverview;
  dailyTrend: AnalyticsDailyPoint[];
  byCategory: AnalyticsCategoryItem[];
  byBank: AnalyticsBankItem[];
  byPaymentMode: AnalyticsModeItem[];
  spendBuckets: AnalyticsBucketItem[];
  topMerchants: AnalyticsMerchantItem[];
  availableBanks: string[];
}

export interface TransactionQueryFilters {
  search: string;
  bank: string;
  paymentMode: string;
  startDate: string;
  endDate: string;
  minAmount: string;
  maxAmount: string;
  page: number;
  limit: number;
  sortBy: 'transactionDate' | 'amount' | 'merchant' | 'bankName' | 'paymentMode';
  sortOrder: 'asc' | 'desc';
}

export interface AiStatusResponse {
  configured: boolean;
  provider: 'gemini';
  model: string;
  missingEnvVar: string | null;
}

export interface AiMessage {
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AiHistoryResponse {
  messages: AiMessage[];
  updatedAt: string | null;
}

export interface AiChatResponse {
  reply: string;
  messages: AiMessage[];
  contextSummary: {
    transactionCount: number;
    totalSpent: number;
    periodLabel: string;
  };
}
