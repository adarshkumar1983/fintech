import React, { useEffect, useState } from 'react';
import {
  CalendarMonthOutlined,
  ReceiptLongOutlined,
  SyncOutlined,
  TodayOutlined,
} from '@mui/icons-material';
import { alpha, Box, Grid, Paper, Skeleton, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import { TransactionSummary } from '../types';
import { formatINR, formatLastSynced } from '../utils/formatters';

interface KpiCardsProps {
  summary: TransactionSummary | null;
  loading: boolean;
}

interface CardConfig {
  label: string;
  shortLabel: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  accentBg: string;
  accentColor: string;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ summary, loading }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isDark = theme.palette.mode === 'dark';
  const bgAlpha = isDark ? 0.16 : 0.1;
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!summary?.lastSyncedAt) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, [summary?.lastSyncedAt]);

  const syncFormatted = formatLastSynced(summary?.lastSyncedAt ?? null);

  const cards: CardConfig[] = [
    {
      label: 'Total Deducted (This Month)',
      shortLabel: 'This Month',
      value: summary ? formatINR(summary.totalThisMonth) : formatINR(0),
      subtitle: summary
        ? `${summary.countThisMonth} debit${summary.countThisMonth === 1 ? '' : 's'} this month`
        : '—',
      icon: <CalendarMonthOutlined fontSize="small" />,
      accentBg: alpha(theme.palette.primary.main, bgAlpha),
      accentColor: theme.palette.primary.main,
    },
    {
      label: 'Total Deducted (Today)',
      shortLabel: 'Today',
      value: summary ? formatINR(summary.totalToday) : formatINR(0),
      subtitle: summary
        ? `${summary.countToday} today · ${formatINR(summary.totalThisWeek)} this week`
        : '—',
      icon: <TodayOutlined fontSize="small" />,
      accentBg: alpha(theme.palette.error.main, bgAlpha),
      accentColor: theme.palette.error.main,
    },
    {
      label: 'Transaction Count',
      shortLabel: 'Debits',
      value: summary ? summary.totalCount.toLocaleString('en-IN') : '0',
      subtitle: summary
        ? `${formatINR(summary.totalAllTime)} tracked overall`
        : '—',
      icon: <ReceiptLongOutlined fontSize="small" />,
      accentBg: alpha(theme.palette.secondary.main, bgAlpha),
      accentColor: theme.palette.secondary.main,
    },
    {
      label: 'Last Synced Time',
      shortLabel: 'Synced',
      value: syncFormatted.primary,
      subtitle: syncFormatted.secondary,
      icon: <SyncOutlined fontSize="small" />,
      accentBg: alpha(theme.palette.text.secondary, bgAlpha),
      accentColor: theme.palette.text.secondary,
    },
  ];

  return (
    <Grid container spacing={{ xs: 1.5, sm: 2.5 }}>
      {cards.map((card) => (
        <Grid item xs={6} sm={6} lg={3} key={card.label}>
          <Paper sx={{ p: { xs: 1.75, sm: 2.5 }, height: '100%' }}>
            <Stack spacing={{ xs: 1, sm: 1.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={0.5}>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  fontWeight={500}
                  sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' }, lineHeight: 1.25 }}
                >
                  {isMobile ? card.shortLabel : card.label}
                </Typography>
                <Box
                  sx={{
                    width: { xs: 28, sm: 34 },
                    height: { xs: 28, sm: 34 },
                    borderRadius: 2,
                    bgcolor: card.accentBg,
                    color: card.accentColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {card.icon}
                </Box>
              </Stack>

              {loading ? (
                <>
                  <Skeleton variant="text" width="70%" height={32} />
                  <Skeleton variant="text" width="55%" height={18} />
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
                    {card.value}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {card.subtitle}
                  </Typography>
                </>
              )}
            </Stack>
          </Paper>
        </Grid>
      ))}
    </Grid>
  );
};
