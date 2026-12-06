import React from 'react';
import {
  Box,
  Grid,
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { TransactionSummary } from '../types';
import { formatINR } from '../utils/formatters';

interface InsightsPanelProps {
  summary: TransactionSummary | null;
  loading: boolean;
}

export const InsightsPanel: React.FC<InsightsPanelProps> = ({ summary, loading }) => {
  if (!loading && (!summary || (summary.byBank.length === 0 && summary.topMerchants.length === 0))) {
    return null;
  }

  const maxBankTotal = Math.max(
    1,
    ...(summary?.byBank.map((b) => b.totalAmount) ?? [1])
  );

  return (
    <Grid container spacing={2.5}>
      <Grid item xs={12} md={6}>
        <Paper sx={{ p: 2.5, height: '100%' }}>
          <Typography variant="subtitle1" fontWeight={600} gutterBottom>
            Deductions by Bank
          </Typography>
          {loading ? (
            <Stack spacing={1.5} mt={1}>
              <Skeleton height={28} />
              <Skeleton height={28} />
              <Skeleton height={28} />
            </Stack>
          ) : (
            <Stack spacing={1.75} mt={1.5}>
              {summary?.byBank.map((bank) => {
                const pct = Math.round((bank.totalAmount / maxBankTotal) * 100);
                return (
                  <Box key={bank.bankName}>
                    <Stack direction="row" justifyContent="space-between" mb={0.5}>
                      <Typography variant="body2" fontWeight={500}>
                        {bank.bankName}{' '}
                        <Typography component="span" variant="caption" color="text.secondary">
                          ({bank.count} txn{bank.count === 1 ? '' : 's'})
                        </Typography>
                      </Typography>
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        sx={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {formatINR(bank.totalAmount)}
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={pct}
                      sx={{ height: 6, borderRadius: 3, bgcolor: 'action.hover' }}
                    />
                  </Box>
                );
              })}
            </Stack>
          )}
        </Paper>
      </Grid>

      <Grid item xs={12} md={6}>
        <Paper sx={{ p: 2.5, height: '100%' }}>
          <Typography variant="subtitle1" fontWeight={600} gutterBottom>
            Top Merchants &amp; Payees
          </Typography>
          {loading ? (
            <Stack spacing={1.5} mt={1}>
              <Skeleton height={28} />
              <Skeleton height={28} />
              <Skeleton height={28} />
            </Stack>
          ) : (
            <Stack spacing={1.5} mt={1.5}>
              {summary?.topMerchants.map((item, idx) => (
                <Stack
                  key={`${item.merchant}-${idx}`}
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{
                    py: 0.75,
                    px: 1.25,
                    borderRadius: 2,
                    bgcolor: 'action.hover',
                  }}
                >
                  <Box sx={{ minWidth: 0, pr: 2 }}>
                    <Typography variant="body2" fontWeight={600} noWrap>
                      {item.merchant}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {item.count} transaction{item.count === 1 ? '' : 's'}
                    </Typography>
                  </Box>
                  <Typography
                    variant="body2"
                    fontWeight={700}
                    color="error.main"
                    sx={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                  >
                    {formatINR(item.totalAmount)}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </Paper>
      </Grid>
    </Grid>
  );
};
