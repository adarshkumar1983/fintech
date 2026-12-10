import axios from 'axios';
import {
  AiChatResponse,
  AiHistoryResponse,
  AiStatusResponse,
  AnalyticsDaysOption,
  BanksResponse,
  SmsConfigResponse,
  SmsIngestResponse,
  SyncResponse,
  TransactionAnalytics,
  TransactionQueryFilters,
  TransactionsResponse,
  TransactionSummary,
  UserProfile,
} from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getGoogleLoginUrl(): string {
  return `${API_BASE_URL}/auth/google`;
}

export async function fetchCurrentUser(): Promise<UserProfile> {
  const { data } = await apiClient.get<{ user: UserProfile }>('/auth/me');
  return data.user;
}

export async function logoutUser(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function syncTransactions(): Promise<SyncResponse> {
  const { data } = await apiClient.post<SyncResponse>('/api/transactions/sync');
  return data;
}

export async function fetchTransactions(
  filters: TransactionQueryFilters
): Promise<TransactionsResponse> {
  const params: Record<string, string | number> = {
    page: filters.page,
    limit: filters.limit,
    sortBy: filters.sortBy,
    sortOrder: filters.sortOrder,
  };

  if (filters.search.trim()) params.search = filters.search.trim();
  if (filters.bank && filters.bank !== 'all') params.bank = filters.bank;
  if (filters.paymentMode && filters.paymentMode !== 'all') {
    params.paymentMode = filters.paymentMode;
  }
  if (filters.startDate) params.startDate = filters.startDate;
  if (filters.endDate) params.endDate = filters.endDate;
  if (filters.minAmount) params.minAmount = filters.minAmount;
  if (filters.maxAmount) params.maxAmount = filters.maxAmount;

  const { data } = await apiClient.get<TransactionsResponse>('/api/transactions', {
    params,
  });
  return data;
}

export async function fetchTransactionSummary(): Promise<TransactionSummary> {
  const { data } = await apiClient.get<TransactionSummary>(
    '/api/transactions/summary'
  );
  return data;
}

export async function fetchTransactionAnalytics(params: {
  days: AnalyticsDaysOption;
  bank: string;
  paymentMode: string;
}): Promise<TransactionAnalytics> {
  const query: Record<string, string> = { days: params.days };
  if (params.bank && params.bank !== 'all') query.bank = params.bank;
  if (params.paymentMode && params.paymentMode !== 'all') {
    query.paymentMode = params.paymentMode;
  }
  const { data } = await apiClient.get<TransactionAnalytics>(
    '/api/transactions/analytics',
    { params: query }
  );
  return data;
}

export async function fetchBanks(
  search = '',
  category = 'all'
): Promise<BanksResponse> {
  const params: Record<string, string> = {};
  if (search.trim()) params.search = search.trim();
  if (category && category !== 'all') params.category = category;

  const { data } = await apiClient.get<BanksResponse>('/api/transactions/banks', {
    params,
  });
  return data;
}

export async function fetchSmsConfig(): Promise<SmsConfigResponse> {
  const { data } = await apiClient.get<SmsConfigResponse>(
    '/api/transactions/sms-config'
  );
  return data;
}

export async function regenerateSmsToken(): Promise<SmsConfigResponse> {
  const { data } = await apiClient.post<SmsConfigResponse>(
    '/api/transactions/sms-config/regenerate'
  );
  return data;
}

export async function pasteBankSms(payload: {
  body: string;
  sender?: string;
}): Promise<SmsIngestResponse> {
  const { data } = await apiClient.post<SmsIngestResponse>(
    '/api/transactions/paste-sms',
    payload
  );
  return data;
}

export async function downloadIosShortcutBlob(
  webhookUrl?: string
): Promise<{ blob: Blob; isTemplate: boolean }> {
  const params: Record<string, string> = {};
  if (webhookUrl?.trim()) {
    params.webhookUrl = webhookUrl.trim();
  }
  const res = await apiClient.get<Blob>('/api/transactions/ios-shortcut', {
    params,
    responseType: 'blob',
  });
  const isTemplate =
    String(res.headers['x-shortcut-template'] ?? '').toLowerCase() === 'true';
  return { blob: res.data, isTemplate };
}

export async function downloadIosAutomationShortcutBlob(): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(
    '/api/transactions/ios-automation-shortcut',
    { responseType: 'blob' }
  );
  return data;
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  const { data } = await apiClient.get<AiStatusResponse>('/api/ai/status');
  return data;
}

export async function fetchAiHistory(): Promise<AiHistoryResponse> {
  const { data } = await apiClient.get<AiHistoryResponse>('/api/ai/history');
  return data;
}

export async function sendAiChat(payload: {
  message: string;
  days: AnalyticsDaysOption;
}): Promise<AiChatResponse> {
  const { data } = await apiClient.post<AiChatResponse>('/api/ai/chat', payload);
  return data;
}

export async function clearAiHistory(): Promise<void> {
  await apiClient.delete('/api/ai/history');
}
