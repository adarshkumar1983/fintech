import React, { useEffect, useMemo, useState } from 'react';
import {
  AccountBalanceWalletOutlined,
  ArrowOutwardOutlined,
  InsightsOutlined,
  LocalOfferOutlined,
  StorefrontOutlined,
  TrendingUpOutlined,
} from '@mui/icons-material';
import {
  alpha,
  Box,
  Chip,
  FormControl,
  Grid,
  InputLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  AnalyticsDaysOption,
  PaymentMode,
  TransactionAnalytics,
} from '../types';
import { formatINR, formatTransactionDate } from '../utils/formatters';

interface AnalyticsDashboardProps {
  analytics: TransactionAnalytics | null;
  loading: boolean;
  days: AnalyticsDaysOption;
  bank: string;
  paymentMode: string;
  onDaysChange: (days: AnalyticsDaysOption) => void;
  onBankChange: (bank: string) => void;
  onPaymentModeChange: (mode: string) => void;
  onDrillDown: (filter: {
    search?: string;
    bank?: string;
    paymentMode?: string;
  }) => void;
}

const CATEGORY_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#06B6D4',
  '#64748B',
];

function getButtonA11yProps(onActivate: () => void, ariaLabel: string) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': ariaLabel,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onActivate();
      }
    },
  };
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  analytics,
  loading,
  days,
  bank,
  paymentMode,
  onDaysChange,
  onBankChange,
  onPaymentModeChange,
  onDrillDown,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  useEffect(() => {
    setHoveredDayIndex(null);
  }, [analytics]);

  const maxDailyAmount = useMemo(() => {
    if (!analytics?.dailyTrend.length) return 1;
    return Math.max(1, ...analytics.dailyTrend.map((d) => d.totalAmount));
  }, [analytics]);

  const maxBucketAmount = useMemo(() => {
    if (!analytics?.spendBuckets.length) return 1;
    return Math.max(1, ...analytics.spendBuckets.map((b) => b.totalAmount));
  }, [analytics]);

  const donutSegments = useMemo(() => {
    const items = analytics?.byCategory ?? [];
    const total = items.reduce((acc, item) => acc + item.totalAmount, 0);
    if (total <= 0) return [];

    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    let accumulated = 0;

    return items.map((item, index) => {
      const fraction = item.totalAmount / total;
      const strokeLength = fraction * circumference;
      const dashOffset = -accumulated * circumference;
      accumulated += fraction;
      return {
        ...item,
        color: CATEGORY_COLORS[index % CATEGORY_COLORS.length] ?? '#64748B',
        strokeDasharray: `${strokeLength} ${circumference - strokeLength}`,
        strokeDashoffset: dashOffset,
      };
    });
  }, [analytics]);

  const hoveredPoint =
    hoveredDayIndex !== null ? analytics?.dailyTrend[hoveredDayIndex] ?? null : null;

  return (
    <Stack spacing={2.5}>
      {/* Filter Controls */}
      <Paper sx={{ p: 2 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', md: 'center' }}
          spacing={2}
        >
          <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
            <Typography variant="h6">Spend Analytics</Typography>
            <Typography variant="body2" color="text.secondary">
              See how much was deducted, which categories &amp; payees received it, and from which
              bank
            </Typography>
          </Box>

          <Stack
            direction="row"
            spacing={1.25}
            flexWrap="wrap"
            useFlexGap
            alignItems="center"
            sx={{ width: { xs: '100%', md: 'auto' } }}
          >
            <ToggleButtonGroup
              size="small"
              exclusive
              value={days}
              onChange={(_e, val: AnalyticsDaysOption | null) => {
                if (val) onDaysChange(val);
              }}
              sx={{ width: { xs: '100%', sm: 'auto' } }}
            >
              <ToggleButton value="7" sx={{ flex: { xs: 1, sm: 'initial' } }}>
                7D
              </ToggleButton>
              <ToggleButton value="30" sx={{ flex: { xs: 1, sm: 'initial' } }}>
                30D
              </ToggleButton>
              <ToggleButton value="90" sx={{ flex: { xs: 1, sm: 'initial' } }}>
                90D
              </ToggleButton>
              <ToggleButton value="all" sx={{ flex: { xs: 1, sm: 'initial' } }}>
                All
              </ToggleButton>
            </ToggleButtonGroup>

            <FormControl size="small" sx={{ flex: { xs: 1, sm: 'initial' }, minWidth: { xs: 130, sm: 165 } }}>
              <InputLabel>Bank</InputLabel>
              <Select
                label="Bank"
                value={bank}
                onChange={(e) => onBankChange(e.target.value)}
              >
                <MenuItem value="all">All Banks</MenuItem>
                {(analytics?.availableBanks ?? []).map((b) => (
                  <MenuItem key={b} value={b}>
                    {b}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ flex: { xs: 1, sm: 'initial' }, minWidth: { xs: 120, sm: 145 } }}>
              <InputLabel>Mode</InputLabel>
              <Select
                label="Mode"
                value={paymentMode}
                onChange={(e) => onPaymentModeChange(e.target.value)}
              >
                <MenuItem value="all">All Modes</MenuItem>
                <MenuItem value="UPI">UPI</MenuItem>
                <MenuItem value="Card">Card</MenuItem>
                <MenuItem value="NEFT/IMPS">NEFT/IMPS</MenuItem>
                <MenuItem value="Bank Transfer">Bank Transfer</MenuItem>
              </Select>
            </FormControl>
          </Stack>
        </Stack>
      </Paper>

      {/* Top Overview Cards */}
      <Grid container spacing={{ xs: 1.5, sm: 2.5 }}>
        {[
          {
            label: 'Period Total Spent',
            shortLabel: 'Total Spent',
            value: analytics ? formatINR(analytics.overview.totalSpent) : formatINR(0),
            subtitle: analytics
              ? `Across ${analytics.overview.transactionCount} debit${analytics.overview.transactionCount === 1 ? '' : 's'}`
              : '—',
            icon: <AccountBalanceWalletOutlined fontSize="small" />,
            color: theme.palette.primary.main,
          },
          {
            label: 'Average Per Debit',
            shortLabel: 'Avg Debit',
            value: analytics ? formatINR(analytics.overview.averageSpend) : formatINR(0),
            subtitle: 'Mean ticket size',
            icon: <TrendingUpOutlined fontSize="small" />,
            color: theme.palette.secondary.main,
          },
          {
            label: 'Largest Single Debit',
            shortLabel: 'Max Debit',
            value: analytics?.overview.maxTransaction
              ? formatINR(analytics.overview.maxTransaction.amount)
              : formatINR(0),
            subtitle: analytics?.overview.maxTransaction
              ? `${analytics.overview.maxTransaction.merchant} · ${analytics.overview.maxTransaction.bankName}`
              : 'No debits in range',
            icon: <InsightsOutlined fontSize="small" />,
            color: theme.palette.error.main,
          },
          {
            label: 'Unique Payees / Places',
            shortLabel: 'Payees',
            value: analytics
              ? analytics.overview.uniqueMerchants.toLocaleString('en-IN')
              : '0',
            subtitle: 'Distinct payees',
            icon: <StorefrontOutlined fontSize="small" />,
            color: theme.palette.info.main,
          },
        ].map((metric) => (
          <Grid item xs={6} sm={6} lg={3} key={metric.label}>
            <Paper sx={{ p: { xs: 1.75, sm: 2.5 }, height: '100%' }}>
              <Stack spacing={{ xs: 1, sm: 1.25 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={0.5}>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    fontWeight={500}
                    sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' }, lineHeight: 1.25 }}
                  >
                    {isMobile ? metric.shortLabel : metric.label}
                  </Typography>
                  <Box
                    sx={{
                      width: { xs: 28, sm: 34 },
                      height: { xs: 28, sm: 34 },
                      borderRadius: 2,
                      bgcolor: alpha(metric.color, theme.palette.mode === 'dark' ? 0.16 : 0.1),
                      color: metric.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {metric.icon}
                  </Box>
                </Stack>
                {loading ? (
                  <>
                    <Skeleton height={30} width="70%" />
                    <Skeleton height={16} width="55%" />
                  </>
                ) : (
                  <>
                    <Typography
                      variant="h5"
                      fontWeight={700}
                      sx={{
                        fontVariantNumeric: 'tabular-nums',
                        fontSize: { xs: '1.1rem', sm: '1.5rem' },
                        lineHeight: 1.2,
                      }}
                    >
                      {metric.value}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {metric.subtitle}
                    </Typography>
                  </>
                )}
              </Stack>
            </Paper>
          </Grid>
        ))}
      </Grid>

      {/* Row 2: Daily Spend Trend + Category Donut ("Where Spent") */}
      <Grid container spacing={2.5}>
        <Grid item xs={12} lg={7}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="flex-start"
              mb={2}
              spacing={1}
            >
              <Box>
                <Typography variant="subtitle1" fontWeight={600}>
                  Daily Spend Trend
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {hoveredPoint
                    ? `${hoveredPoint.label}: ${formatINR(hoveredPoint.totalAmount)} (${hoveredPoint.count} txn${hoveredPoint.count === 1 ? '' : 's'})`
                    : 'Tap or hover any bar to inspect daily total'}
                </Typography>
              </Box>
              <Chip
                size="small"
                variant="outlined"
                label={`Peak: ${formatINR(maxDailyAmount === 1 && !analytics?.dailyTrend.some((d) => d.totalAmount > 0) ? 0 : maxDailyAmount)}`}
              />
            </Stack>

            {loading ? (
              <Skeleton variant="rounded" height={200} />
            ) : !analytics?.dailyTrend.length ? (
              <Box sx={{ py: 8, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  No debit activity in this period.
                </Typography>
              </Box>
            ) : (
              <Box>
                <Box
                  sx={{
                    height: { xs: 160, sm: 210 },
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: analytics.dailyTrend.length > 35 ? '2px' : '6px',
                    pt: 2,
                    pb: 1,
                    borderBottom: 1,
                    borderColor: 'divider',
                  }}
                >
                  {analytics.dailyTrend.map((point, idx) => {
                    const heightPct =
                      point.totalAmount > 0
                        ? Math.max(4, Math.round((point.totalAmount / maxDailyAmount) * 100))
                        : 2;
                    const isHovered = hoveredDayIndex === idx;
                    return (
                      <Tooltip
                        key={point.date}
                        title={`${point.label} — ${formatINR(point.totalAmount)} (${point.count} txn${point.count === 1 ? '' : 's'})`}
                        arrow
                      >
                        <Box
                          onMouseEnter={() => setHoveredDayIndex(idx)}
                          onMouseLeave={() => setHoveredDayIndex(null)}
                          onClick={() => setHoveredDayIndex(idx)}
                          {...getButtonA11yProps(
                            () => setHoveredDayIndex(idx),
                            `${point.label}: ${formatINR(point.totalAmount)} across ${point.count} transaction${point.count === 1 ? '' : 's'}`
                          )}
                          sx={{
                            flex: 1,
                            height: '100%',
                            display: 'flex',
                            alignItems: 'flex-end',
                            cursor: 'pointer',
                            borderRadius: 0.5,
                            '&:focus-visible': {
                              outline: '2px solid',
                              outlineColor: 'primary.main',
                              outlineOffset: 2,
                            },
                          }}
                        >
                          <Box
                            sx={{
                              width: '100%',
                              height: `${heightPct}%`,
                              borderRadius: '4px 4px 0 0',
                              bgcolor:
                                point.totalAmount === 0
                                  ? 'action.hover'
                                  : isHovered
                                    ? 'primary.light'
                                    : 'primary.main',
                              transition: 'height 0.2s ease, background-color 0.15s ease',
                            }}
                          />
                        </Box>
                      </Tooltip>
                    );
                  })}
                </Box>

                <Stack direction="row" justifyContent="space-between" mt={1}>
                  <Typography variant="caption" color="text.secondary">
                    {analytics.dailyTrend[0]?.label}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {analytics.dailyTrend[Math.floor(analytics.dailyTrend.length / 2)]?.label}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {analytics.dailyTrend[analytics.dailyTrend.length - 1]?.label}
                  </Typography>
                </Stack>
              </Box>
            )}
          </Paper>
        </Grid>

        <Grid item xs={12} lg={5}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Stack direction="row" spacing={1} alignItems="center" mb={2}>
              <LocalOfferOutlined fontSize="small" color="primary" />
              <Box>
                <Typography variant="subtitle1" fontWeight={600}>
                  Where You Spent (By Category)
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Auto-grouped from merchant &amp; payee names
                </Typography>
              </Box>
            </Stack>

            {loading ? (
              <Skeleton variant="rounded" height={220} />
            ) : !analytics?.byCategory.length ? (
              <Box sx={{ py: 8, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  No category data for the selected filters.
                </Typography>
              </Box>
            ) : (
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2.5}
                alignItems="center"
              >
                <Box sx={{ position: 'relative', width: 164, height: 164, flexShrink: 0 }}>
                  <svg
                    width="164"
                    height="164"
                    viewBox="0 0 164 164"
                    role="img"
                    aria-label="Spend distribution donut chart by category"
                  >
                    <circle
                      cx="82"
                      cy="82"
                      r="64"
                      fill="none"
                      stroke={theme.palette.divider}
                      strokeWidth="20"
                    />
                    <g transform="rotate(-90 82 82)">
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.category}
                          cx="82"
                          cy="82"
                          r="64"
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="20"
                          strokeDasharray={seg.strokeDasharray}
                          strokeDashoffset={seg.strokeDashoffset}
                        />
                      ))}
                    </g>
                  </svg>
                  <Box
                    sx={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center',
                      px: 2,
                    }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      Total
                    </Typography>
                    <Typography
                      variant="body2"
                      fontWeight={700}
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {formatINR(analytics.overview.totalSpent)}
                    </Typography>
                  </Box>
                </Box>

                <Stack spacing={1.1} sx={{ flex: 1, width: '100%', minWidth: 0 }}>
                  {donutSegments.map((seg) => (
                    <Stack
                      key={seg.category}
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      spacing={1}
                    >
                      <Stack direction="row" spacing={1} alignItems="center" minWidth={0}>
                        <Box
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            bgcolor: seg.color,
                            flexShrink: 0,
                          }}
                        />
                        <Typography variant="body2" noWrap>
                          {seg.category}
                        </Typography>
                      </Stack>
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        sx={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                      >
                        {formatINR(seg.totalAmount)}{' '}
                        <Typography component="span" variant="caption" color="text.secondary">
                          ({seg.percentage}%)
                        </Typography>
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Stack>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* Row 3: By Bank, By Payment Mode, and Ticket Size Distribution */}
      <Grid container spacing={2.5}>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>
              Spend by Bank Account
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" mb={2}>
              Click a bank to view its transactions
            </Typography>
            {loading ? (
              <Skeleton variant="rounded" height={150} />
            ) : !analytics?.byBank.length ? (
              <Typography variant="body2" color="text.secondary">
                No bank data in range.
              </Typography>
            ) : (
              <Stack spacing={1.75}>
                {analytics.byBank.map((item) => (
                  <Box
                    key={item.bankName}
                    onClick={() => onDrillDown({ bank: item.bankName })}
                    {...getButtonA11yProps(
                      () => onDrillDown({ bank: item.bankName }),
                      `Filter transactions for ${item.bankName}, total ${formatINR(item.totalAmount)}`
                    )}
                    sx={{
                      cursor: 'pointer',
                      p: 0.75,
                      mx: -0.75,
                      borderRadius: 1.5,
                      '&:hover': { bgcolor: 'action.hover' },
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: 2,
                      },
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" mb={0.5}>
                      <Typography variant="body2" fontWeight={500}>
                        {item.bankName}{' '}
                        <Typography component="span" variant="caption" color="text.secondary">
                          ({item.count})
                        </Typography>
                      </Typography>
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        sx={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatINR(item.totalAmount)} ({item.percentage}%)
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={item.percentage}
                      sx={{ height: 7, borderRadius: 3, bgcolor: 'action.hover' }}
                    />
                  </Box>
                ))}
              </Stack>
            )}
          </Paper>
        </Grid>

        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>
              Spend by Payment Mode
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" mb={2}>
              Click a mode to filter transactions
            </Typography>
            {loading ? (
              <Skeleton variant="rounded" height={150} />
            ) : !analytics?.byPaymentMode.length ? (
              <Typography variant="body2" color="text.secondary">
                No mode data in range.
              </Typography>
            ) : (
              <Stack spacing={1.75}>
                {analytics.byPaymentMode.map((item: {
                  paymentMode: PaymentMode;
                  totalAmount: number;
                  count: number;
                  percentage: number;
                }) => (
                  <Box
                    key={item.paymentMode}
                    onClick={() => onDrillDown({ paymentMode: item.paymentMode })}
                    {...getButtonA11yProps(
                      () => onDrillDown({ paymentMode: item.paymentMode }),
                      `Filter transactions by ${item.paymentMode}, total ${formatINR(item.totalAmount)}`
                    )}
                    sx={{
                      cursor: 'pointer',
                      p: 0.75,
                      mx: -0.75,
                      borderRadius: 1.5,
                      '&:hover': { bgcolor: 'action.hover' },
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: 2,
                      },
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" mb={0.5}>
                      <Typography variant="body2" fontWeight={500}>
                        {item.paymentMode}{' '}
                        <Typography component="span" variant="caption" color="text.secondary">
                          ({item.count} txn{item.count === 1 ? '' : 's'})
                        </Typography>
                      </Typography>
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        sx={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatINR(item.totalAmount)} ({item.percentage}%)
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={item.percentage}
                      color="secondary"
                      sx={{ height: 7, borderRadius: 3, bgcolor: 'action.hover' }}
                    />
                  </Box>
                ))}
              </Stack>
            )}
          </Paper>
        </Grid>

        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2.5, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>
              Payment Size Breakdown
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" mb={2}>
              Small everyday spends vs. large transfers
            </Typography>
            {loading ? (
              <Skeleton variant="rounded" height={150} />
            ) : (
              <Stack spacing={1.5}>
                {(analytics?.spendBuckets ?? []).map((bucket) => {
                  const pct =
                    bucket.totalAmount > 0
                      ? Math.round((bucket.totalAmount / maxBucketAmount) * 100)
                      : 0;
                  return (
                    <Box key={bucket.label}>
                      <Stack direction="row" justifyContent="space-between" mb={0.4}>
                        <Typography variant="body2" fontWeight={500}>
                          {bucket.label}{' '}
                          <Typography component="span" variant="caption" color="text.secondary">
                            ({bucket.count})
                          </Typography>
                        </Typography>
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatINR(bucket.totalAmount)}
                        </Typography>
                      </Stack>
                      <LinearProgress
                        variant="determinate"
                        value={pct}
                        color="info"
                        sx={{ height: 6, borderRadius: 3, bgcolor: 'action.hover' }}
                      />
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* Row 4: Top Payees / Merchants Leaderboard */}
      <Paper sx={{ p: 2.5 }}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          mb={2}
        >
          <Box>
            <Typography variant="subtitle1" fontWeight={600}>
              Where Each Rupee Went — Top Merchants &amp; Payees
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Click any payee to view all matching debit transactions
            </Typography>
          </Box>
        </Stack>

        {loading ? (
          <Stack spacing={1.25}>
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton height={44} />
          </Stack>
        ) : !analytics?.topMerchants.length ? (
          <Typography variant="body2" color="text.secondary" py={3} textAlign="center">
            No transactions found for the selected filters.
          </Typography>
        ) : (
          <Stack spacing={1.25}>
            {analytics.topMerchants.map((item, idx) => (
              <Paper
                key={`${item.merchant}-${idx}`}
                onClick={() => onDrillDown({ search: item.merchant })}
                {...getButtonA11yProps(
                  () => onDrillDown({ search: item.merchant }),
                  `View transactions for ${item.merchant}, total ${formatINR(item.totalAmount)}`
                )}
                sx={{
                  p: 1.5,
                  cursor: 'pointer',
                  bgcolor: 'action.hover',
                  transition: 'border-color 0.15s',
                  '&:hover': { borderColor: 'primary.main' },
                  '&:focus-visible': {
                    outline: '2px solid',
                    outlineColor: 'primary.main',
                    outlineOffset: 2,
                  },
                }}
              >
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  justifyContent="space-between"
                  alignItems={{ xs: 'flex-start', sm: 'center' }}
                  spacing={1.5}
                >
                  <Stack direction="row" spacing={1.5} alignItems="center" minWidth={0}>
                    <Chip
                      label={`#${idx + 1}`}
                      size="small"
                      color={idx === 0 ? 'primary' : 'default'}
                      variant={idx === 0 ? 'filled' : 'outlined'}
                      sx={{ minWidth: 38 }}
                    />
                    <Box sx={{ minWidth: 0 }}>
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                        <Typography variant="body2" fontWeight={700} noWrap>
                          {item.merchant}
                        </Typography>
                        <Chip
                          label={item.category}
                          size="small"
                          variant="outlined"
                          sx={{ height: 20, fontSize: '0.7rem' }}
                        />
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        {item.bankName} · {item.count} payment{item.count === 1 ? '' : 's'} · Last{' '}
                        {formatTransactionDate(item.lastDate)}
                      </Typography>
                    </Box>
                  </Stack>

                  <Stack
                    direction="row"
                    spacing={1.5}
                    alignItems="center"
                    sx={{ alignSelf: { xs: 'flex-end', sm: 'center' }, flexShrink: 0 }}
                  >
                    <Box sx={{ textAlign: 'right' }}>
                      <Typography
                        variant="body2"
                        fontWeight={700}
                        color="error.main"
                        sx={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatINR(item.totalAmount)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {item.percentage}% of total
                      </Typography>
                    </Box>
                    <ArrowOutwardOutlined fontSize="small" color="action" />
                  </Stack>
                </Stack>
              </Paper>
            ))}
          </Stack>
        )}
      </Paper>
    </Stack>
  );
};
