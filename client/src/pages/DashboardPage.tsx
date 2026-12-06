import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccountBalanceOutlined,
  AutoAwesomeOutlined,
  BarChartOutlined,
  DarkModeOutlined,
  LightModeOutlined,
  LogoutOutlined,
  ReceiptLongOutlined,
  SmsOutlined,
  SyncOutlined,
  WarningAmberOutlined,
} from '@mui/icons-material';
import {
  Alert,
  alpha,
  AppBar,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Container,
  IconButton,
  Snackbar,
  Stack,
  Tab,
  Tabs,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import axios from 'axios';
import {
  fetchBanks,
  fetchTransactionAnalytics,
  fetchTransactionSummary,
  fetchTransactions,
  getGoogleLoginUrl,
  syncTransactions,
} from '../api/client';
import { AiAssistantPanel } from '../components/AiAssistantPanel';
import { AnalyticsDashboard } from '../components/AnalyticsDashboard';
import { BankDirectoryDialog } from '../components/BankDirectoryDialog';
import { KpiCards } from '../components/KpiCards';
import { MobileSmsDialog } from '../components/MobileSmsDialog';
import { TransactionDetailDrawer } from '../components/TransactionDetailDrawer';
import { TransactionsTable } from '../components/TransactionsTable';
import { useAuth } from '../context/AuthContext';
import { useThemeMode } from '../context/ThemeModeContext';
import {
  AnalyticsDaysOption,
  BankDirectoryItem,
  PaginationInfo,
  TransactionAnalytics,
  TransactionItem,
  TransactionQueryFilters,
  TransactionSummary,
} from '../types';

const DEFAULT_FILTERS: TransactionQueryFilters = {
  search: '',
  bank: 'all',
  paymentMode: 'all',
  startDate: '',
  endDate: '',
  minAmount: '',
  maxAmount: '',
  page: 1,
  limit: 20,
  sortBy: 'transactionDate',
  sortOrder: 'desc',
};

export const DashboardPage: React.FC = () => {
  const { user, logout, refreshUser } = useAuth();
  const { mode, toggleMode } = useThemeMode();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const [filters, setFilters] = useState<TransactionQueryFilters>(DEFAULT_FILTERS);
  const filtersRef = useRef<TransactionQueryFilters>(filters);
  filtersRef.current = filters;
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    limit: 20,
    totalCount: 0,
    totalPages: 1,
  });
  const [banks, setBanks] = useState<BankDirectoryItem[]>([]);
  const [bankDirectoryOpen, setBankDirectoryOpen] = useState<boolean>(false);
  const [mobileSmsOpen, setMobileSmsOpen] = useState<boolean>(false);
  const [summary, setSummary] = useState<TransactionSummary | null>(null);
  const [activeTab, setActiveTab] = useState<'analytics' | 'transactions' | 'assistant'>('analytics');
  const [selectedTransaction, setSelectedTransaction] = useState<TransactionItem | null>(null);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<TransactionAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState<boolean>(true);
  const [analyticsDays, setAnalyticsDays] = useState<AnalyticsDaysOption>('30');
  const [analyticsBank, setAnalyticsBank] = useState<string>('all');
  const [analyticsMode, setAnalyticsMode] = useState<string>('all');
  const analyticsFiltersRef = useRef({
    days: analyticsDays,
    bank: analyticsBank,
    paymentMode: analyticsMode,
  });
  analyticsFiltersRef.current = {
    days: analyticsDays,
    bank: analyticsBank,
    paymentMode: analyticsMode,
  };
  const analyticsReqIdRef = useRef(0);
  const listReqIdRef = useRef(0);

  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [loadingSummary, setLoadingSummary] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [needsReauth, setNeedsReauth] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'info' | 'error';
  }>({
    open: false,
    message: '',
    severity: 'info',
  });

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const data = await fetchTransactionSummary();
      setSummary(data);
      if (data.needsReauth) {
        setNeedsReauth(true);
      }
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        void refreshUser();
      } else {
        console.error('Failed to load summary:', err);
      }
    } finally {
      setLoadingSummary(false);
    }
  }, [refreshUser]);

  const loadBanks = useCallback(async () => {
    try {
      const data = await fetchBanks();
      setBanks(data.banks);
    } catch (err) {
      if (!axios.isAxiosError(err) || err.response?.status !== 401) {
        console.error('Failed to load banks directory:', err);
      }
    }
  }, []);

  const loadAnalytics = useCallback(
    async (
      days: AnalyticsDaysOption = analyticsFiltersRef.current.days,
      bank: string = analyticsFiltersRef.current.bank,
      mode: string = analyticsFiltersRef.current.paymentMode
    ) => {
      const reqId = ++analyticsReqIdRef.current;
      setLoadingAnalytics(true);
      setAnalyticsError(null);
      try {
        const data = await fetchTransactionAnalytics({
          days,
          bank,
          paymentMode: mode,
        });
        if (reqId === analyticsReqIdRef.current) {
          setAnalytics(data);
        }
      } catch (err) {
        if (reqId !== analyticsReqIdRef.current) return;
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          void refreshUser();
          return;
        }
        console.error('Failed to load analytics:', err);
        setAnalyticsError('Unable to load spend analytics. Please retry.');
      } finally {
        if (reqId === analyticsReqIdRef.current) {
          setLoadingAnalytics(false);
        }
      }
    },
    [refreshUser]
  );

  const loadTransactions = useCallback(
    async (activeFilters: TransactionQueryFilters) => {
      const reqId = ++listReqIdRef.current;
      setLoadingList(true);
      setFetchError(null);
      try {
        const data = await fetchTransactions(activeFilters);
        if (reqId === listReqIdRef.current) {
          setTransactions(data.transactions);
          setPagination(data.pagination);
        }
      } catch (err) {
        if (reqId !== listReqIdRef.current) return;
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          void refreshUser();
          return;
        }
        console.error('Failed to load transactions:', err);
        setFetchError(
          'Unable to load transactions. Please check your connection and try again.'
        );
      } finally {
        if (reqId === listReqIdRef.current) {
          setLoadingList(false);
        }
      }
    },
    [refreshUser]
  );

  useEffect(() => {
    void loadSummary();
    void loadBanks();
  }, [loadSummary, loadBanks]);

  useEffect(() => {
    void loadAnalytics(analyticsDays, analyticsBank, analyticsMode);
  }, [analyticsDays, analyticsBank, analyticsMode, loadAnalytics]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTransactions(filters);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [filters, loadTransactions]);

  useEffect(() => {
    if (user?.needsReauth) {
      setNeedsReauth(true);
    }
  }, [user?.needsReauth]);

  // Listen for real-time phone SMS & Gmail auto-sync events with a stable SSE connection
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const apiBase = import.meta.env.VITE_API_URL ?? '';
    const source = new EventSource(`${apiBase}/api/transactions/events`, {
      withCredentials: true,
    });

    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as {
          status?: string;
          message?: string;
        };
        if (data.status === 'CREATED' || data.status === 'GMAIL_SYNCED') {
          setToast({
            open: true,
            severity: 'success',
            message:
              data.status === 'GMAIL_SYNCED'
                ? (data.message ?? 'Auto-synced new Gmail debits.')
                : `Phone SMS received: ${data.message ?? 'New debit recorded.'}`,
          });
          void Promise.all([
            loadSummary(),
            loadBanks(),
            loadAnalytics(
              analyticsFiltersRef.current.days,
              analyticsFiltersRef.current.bank,
              analyticsFiltersRef.current.paymentMode
            ),
            loadTransactions(filtersRef.current),
          ]);
        }
      } catch {
        // ignore malformed SSE message
      }
    };

    return () => {
      source.close();
    };
  }, [userId, loadSummary, loadBanks, loadAnalytics, loadTransactions]);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const result = await syncTransactions();
      setNeedsReauth(false);
      setToast({
        open: true,
        severity: result.newlyDetectedCount > 0 ? 'success' : 'info',
        message: result.message,
      });
      await Promise.all([
        loadSummary(),
        loadBanks(),
        loadAnalytics(
          analyticsFiltersRef.current.days,
          analyticsFiltersRef.current.bank,
          analyticsFiltersRef.current.paymentMode
        ),
        loadTransactions(filtersRef.current),
        refreshUser(),
      ]);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.error === 'REAUTH_REQUIRED') {
        setNeedsReauth(true);
        const serverMsg = (err.response.data as { message?: string }).message;
        setToast({
          open: true,
          severity: 'error',
          message:
            serverMsg ||
            'Your Google OAuth session expired or was revoked. Please reconnect your Google account.',
        });
      } else {
        const serverMsg = axios.isAxiosError(err)
          ? (err.response?.data as { message?: string } | undefined)?.message
          : undefined;
        setToast({
          open: true,
          severity: 'error',
          message: serverMsg || 'Gmail sync failed. Please try again in a moment.',
        });
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleFiltersChange = (next: Partial<TransactionQueryFilters>) => {
    setFilters((prev) => ({ ...prev, ...next }));
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const handleReconnectGoogle = () => {
    window.location.href = getGoogleLoginUrl();
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', pb: 6 }}>
      <AppBar
        position="sticky"
        color="inherit"
        elevation={0}
        sx={{
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: (t) =>
            alpha(t.palette.background.paper, t.palette.mode === 'dark' ? 0.85 : 0.88),
          backdropFilter: 'blur(14px)',
        }}
      >
        <Toolbar sx={{ justifyContent: 'space-between' }}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: 2,
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AccountBalanceOutlined fontSize="small" />
            </Box>
            <Box>
              <Typography variant="h6" lineHeight={1.2}>
                DebitTrack
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: { xs: 'none', sm: 'block' } }}
              >
                UPI &amp; Bank Deduction Monitor
              </Typography>
            </Box>
          </Stack>

          <Stack direction="row" spacing={{ xs: 1, sm: 2 }} alignItems="center">
            {user && (
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                sx={{ display: { xs: 'none', md: 'flex' } }}
              >
                <Avatar
                  src={user.picture}
                  alt={user.name}
                  sx={{ width: 32, height: 32 }}
                >
                  {user.name.charAt(0).toUpperCase()}
                </Avatar>
                <Box>
                  <Typography variant="body2" fontWeight={600} lineHeight={1.2}>
                    {user.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {user.email}
                  </Typography>
                </Box>
              </Stack>
            )}

            <Tooltip title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              <IconButton onClick={toggleMode} size="small" aria-label="Toggle color mode">
                {mode === 'dark' ? (
                  <LightModeOutlined fontSize="small" />
                ) : (
                  <DarkModeOutlined fontSize="small" />
                )}
              </IconButton>
            </Tooltip>

            {isMobile ? (
              <Tooltip title="Sign out">
                <IconButton
                  onClick={() => void logout()}
                  size="small"
                  aria-label="Sign out"
                >
                  <LogoutOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
            ) : (
              <Button
                variant="outlined"
                size="small"
                color="inherit"
                startIcon={<LogoutOutlined fontSize="small" />}
                onClick={() => void logout()}
              >
                Sign out
              </Button>
            )}
          </Stack>
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ mt: { xs: 2, sm: 3.5 }, px: { xs: 1.5, sm: 3 } }}>
        <Stack spacing={{ xs: 2, sm: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            spacing={1.5}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="h4"
                sx={{ fontSize: { xs: '1.3rem', sm: '2.125rem' } }}
                noWrap
              >
                {isMobile ? 'Overview' : 'Expense & Debit Overview'}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ display: { xs: 'none', sm: 'block' } }}
              >
                Automated tracking across {banks.length || 60}+ Indian public, private, small
                finance, payments &amp; foreign banks
              </Typography>
            </Box>

            {isMobile ? (
              <Stack direction="row" spacing={0.75} alignItems="center" flexShrink={0}>
                <Tooltip title="Mobile SMS / Quick Add">
                  <IconButton
                    color="primary"
                    onClick={() => setMobileSmsOpen(true)}
                    aria-label="Mobile SMS"
                    sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}
                  >
                    <SmsOutlined fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={`Browse Banks (${banks.length || 60}+)`}>
                  <IconButton
                    color="primary"
                    onClick={() => setBankDirectoryOpen(true)}
                    aria-label="Browse Banks"
                    sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}
                  >
                    <AccountBalanceOutlined fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={syncing ? 'Syncing Gmail...' : 'Sync Gmail Now'}>
                  <span>
                    <IconButton
                      color="primary"
                      disabled={syncing}
                      onClick={() => void handleSyncNow()}
                      aria-label="Sync Now"
                      sx={{
                        bgcolor: 'primary.main',
                        color: 'primary.contrastText',
                        borderRadius: 2,
                        '&:hover': { bgcolor: 'primary.dark' },
                        '&.Mui-disabled': {
                          bgcolor: 'action.disabledBackground',
                        },
                      }}
                    >
                      {syncing ? (
                        <CircularProgress size={20} color="inherit" />
                      ) : (
                        <SyncOutlined fontSize="small" />
                      )}
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            ) : (
              <Stack direction="row" spacing={1.25} flexShrink={0}>
                <Button
                  variant="outlined"
                  size="large"
                  startIcon={<SmsOutlined />}
                  onClick={() => setMobileSmsOpen(true)}
                >
                  Mobile SMS / Quick Add
                </Button>
                <Button
                  variant="outlined"
                  size="large"
                  startIcon={<AccountBalanceOutlined />}
                  onClick={() => setBankDirectoryOpen(true)}
                >
                  Banks ({banks.length || 60}+)
                </Button>
                <Button
                  variant="contained"
                  size="large"
                  disabled={syncing}
                  onClick={() => void handleSyncNow()}
                  startIcon={
                    syncing ? (
                      <CircularProgress size={18} color="inherit" />
                    ) : (
                      <SyncOutlined />
                    )
                  }
                  sx={{ px: 3, py: 1.25 }}
                >
                  {syncing ? 'Syncing Gmail...' : 'Sync Now'}
                </Button>
              </Stack>
            )}
          </Stack>

          {needsReauth && (
            <Alert
              severity="warning"
              icon={<WarningAmberOutlined />}
              action={
                <Button
                  color="warning"
                  variant="contained"
                  size="small"
                  onClick={handleReconnectGoogle}
                >
                  Reconnect Google
                </Button>
              }
            >
              Your Google Gmail authorization needs to be refreshed before syncing new bank alerts.
            </Alert>
          )}

          {activeTab === 'transactions' && fetchError && (
            <Alert
              severity="error"
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => void loadTransactions(filters)}
                >
                  Retry
                </Button>
              }
            >
              {fetchError}
            </Alert>
          )}

          {activeTab === 'analytics' && analyticsError && (
            <Alert
              severity="error"
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() =>
                    void loadAnalytics(
                      analyticsFiltersRef.current.days,
                      analyticsFiltersRef.current.bank,
                      analyticsFiltersRef.current.paymentMode
                    )
                  }
                >
                  Retry
                </Button>
              }
            >
              {analyticsError}
            </Alert>
          )}

          <KpiCards summary={summary} loading={loadingSummary} />

          <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
            <Tabs
              value={activeTab}
              variant={isMobile ? 'fullWidth' : 'standard'}
              onChange={(_e, val: 'analytics' | 'transactions' | 'assistant') =>
                setActiveTab(val)
              }
            >
              <Tab
                value="analytics"
                icon={<BarChartOutlined fontSize="small" />}
                iconPosition="start"
                label={isMobile ? 'Analytics' : 'Spend Analytics'}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              />
              <Tab
                value="transactions"
                icon={<ReceiptLongOutlined fontSize="small" />}
                iconPosition="start"
                label={
                  isMobile
                    ? `Debits (${pagination.totalCount})`
                    : `Transactions (${pagination.totalCount})`
                }
                sx={{ textTransform: 'none', fontWeight: 600 }}
              />
              <Tab
                value="assistant"
                icon={<AutoAwesomeOutlined fontSize="small" />}
                iconPosition="start"
                label={isMobile ? 'AI' : 'AI Assistant'}
                sx={{ textTransform: 'none', fontWeight: 600 }}
              />
            </Tabs>
          </Box>

          {activeTab === 'analytics' ? (
            <AnalyticsDashboard
              analytics={analytics}
              loading={loadingAnalytics}
              days={analyticsDays}
              bank={analyticsBank}
              paymentMode={analyticsMode}
              onDaysChange={setAnalyticsDays}
              onBankChange={setAnalyticsBank}
              onPaymentModeChange={setAnalyticsMode}
              onDrillDown={(drill) => {
                setFilters({
                  ...DEFAULT_FILTERS,
                  ...(drill.search ? { search: drill.search } : {}),
                  ...(drill.bank ? { bank: drill.bank } : {}),
                  ...(drill.paymentMode ? { paymentMode: drill.paymentMode } : {}),
                });
                setActiveTab('transactions');
              }}
            />
          ) : activeTab === 'transactions' ? (
            <TransactionsTable
              transactions={transactions}
              pagination={pagination}
              banks={banks}
              filters={filters}
              loading={loadingList}
              syncing={syncing}
              onFiltersChange={handleFiltersChange}
              onResetFilters={handleResetFilters}
              onSyncNow={() => void handleSyncNow()}
              onOpenBankDirectory={() => setBankDirectoryOpen(true)}
              onSelectTransaction={(txn) => setSelectedTransaction(txn)}
            />
          ) : (
            <AiAssistantPanel
              days={analyticsDays}
              onDaysChange={setAnalyticsDays}
              analytics={analytics}
              pendingPrompt={pendingAiPrompt}
              onPendingPromptConsumed={() => setPendingAiPrompt(null)}
              onUnauthorized={() => void refreshUser()}
            />
          )}
        </Stack>
      </Container>

      <BankDirectoryDialog
        open={bankDirectoryOpen}
        onClose={() => setBankDirectoryOpen(false)}
        banks={banks}
        selectedBank={filters.bank}
        onSelectBank={(bankName) => {
          handleFiltersChange({ bank: bankName, page: 1 });
          setActiveTab('transactions');
        }}
      />

      <MobileSmsDialog
        open={mobileSmsOpen}
        onClose={() => setMobileSmsOpen(false)}
        onTransactionCreated={async (message) => {
          setToast({ open: true, severity: 'success', message });
          await Promise.all([
            loadSummary(),
            loadBanks(),
            loadAnalytics(
              analyticsFiltersRef.current.days,
              analyticsFiltersRef.current.bank,
              analyticsFiltersRef.current.paymentMode
            ),
            loadTransactions(filtersRef.current),
          ]);
        }}
      />

      <TransactionDetailDrawer
        transaction={selectedTransaction}
        onClose={() => setSelectedTransaction(null)}
        onAskAi={(prompt) => {
          setPendingAiPrompt(prompt);
          setActiveTab('assistant');
        }}
      />

      <Snackbar
        open={toast.open}
        autoHideDuration={5000}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
          severity={toast.severity}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};
