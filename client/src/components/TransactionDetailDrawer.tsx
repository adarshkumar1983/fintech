import React, { useState } from 'react';
import {
  AccountBalanceOutlined,
  AutoAwesomeOutlined,
  CheckOutlined,
  CloseOutlined,
  ContentCopyOutlined,
  CreditCardOutlined,
  MailOutline,
  QrCode2Outlined,
  SmsOutlined,
  SwapHorizOutlined,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { PaymentMode, TransactionItem } from '../types';
import { formatINR, formatTransactionDate } from '../utils/formatters';

interface TransactionDetailDrawerProps {
  transaction: TransactionItem | null;
  onClose: () => void;
  onAskAi: (prompt: string) => void;
}

const MODE_ICONS: Record<PaymentMode, React.ReactNode> = {
  UPI: <QrCode2Outlined fontSize="small" />,
  Card: <CreditCardOutlined fontSize="small" />,
  'NEFT/IMPS': <SwapHorizOutlined fontSize="small" />,
  'Bank Transfer': <AccountBalanceOutlined fontSize="small" />,
};

export const TransactionDetailDrawer: React.FC<TransactionDetailDrawerProps> = ({
  transaction,
  onClose,
  onAskAi,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [copiedField, setCopiedField] = useState<'utr' | 'vpa' | null>(null);

  const handleCopy = async (field: 'utr' | 'vpa', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // ignore clipboard errors on non-HTTPS origins
    }
  };

  return (
    <Drawer
      anchor={isMobile ? 'bottom' : 'right'}
      open={Boolean(transaction)}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: isMobile ? '100%' : 420,
          maxHeight: isMobile ? '85vh' : '100%',
          borderRadius: isMobile ? '20px 20px 0 0' : 0,
          p: { xs: 2.25, sm: 3 },
        },
      }}
    >
      {transaction && (
        <Stack spacing={2.5} sx={{ height: '100%' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Stack direction="row" spacing={1} alignItems="center">
              <Box
                sx={{
                  width: 34,
                  height: 34,
                  borderRadius: 2,
                  bgcolor: 'action.hover',
                  color: 'primary.main',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {MODE_ICONS[transaction.paymentMode]}
              </Box>
              <Typography variant="subtitle1" fontWeight={700}>
                Debit Details
              </Typography>
            </Stack>
            <IconButton onClick={onClose} size="small" aria-label="Close debit details">
              <CloseOutlined fontSize="small" />
            </IconButton>
          </Stack>

          <Paper sx={{ p: 2.25, bgcolor: 'background.default', textAlign: 'center' }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              AMOUNT DEDUCTED
            </Typography>
            <Typography
              variant="h4"
              color="error.main"
              sx={{ mt: 0.5, fontVariantNumeric: 'tabular-nums' }}
            >
              -{formatINR(transaction.amount)}
            </Typography>
            <Typography variant="body1" fontWeight={600} sx={{ mt: 0.75 }}>
              {transaction.merchant}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatTransactionDate(transaction.transactionDate)}
            </Typography>
          </Paper>

          <Stack spacing={1.5} sx={{ flex: 1, overflowY: 'auto' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="body2" color="text.secondary">
                Bank Account
              </Typography>
              <Typography variant="body2" fontWeight={600}>
                {transaction.bankName}
                {transaction.accountLast4 ? ` · ••${transaction.accountLast4}` : ''}
              </Typography>
            </Stack>

            <Divider />

            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="body2" color="text.secondary">
                Payment Mode
              </Typography>
              <Chip label={transaction.paymentMode} size="small" variant="outlined" />
            </Stack>

            <Divider />

            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="body2" color="text.secondary">
                Detected Via
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                color={transaction.source && transaction.source !== 'GMAIL' ? 'info' : 'default'}
                icon={
                  transaction.source && transaction.source !== 'GMAIL' ? (
                    <SmsOutlined fontSize="small" />
                  ) : (
                    <MailOutline fontSize="small" />
                  )
                }
                label={
                  transaction.source === 'SMS_WEBHOOK'
                    ? 'Auto Mobile SMS'
                    : transaction.source === 'SMS_MANUAL'
                      ? 'Pasted SMS'
                      : 'Gmail Alert'
                }
              />
            </Stack>

            {transaction.vpa && (
              <>
                <Divider />
                <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                  <Typography variant="body2" color="text.secondary">
                    UPI VPA
                  </Typography>
                  <Stack direction="row" spacing={0.5} alignItems="center" minWidth={0}>
                    <Typography variant="body2" fontWeight={500} noWrap>
                      {transaction.vpa}
                    </Typography>
                    <Tooltip title={copiedField === 'vpa' ? 'Copied' : 'Copy VPA'}>
                      <IconButton
                        size="small"
                        aria-label="Copy UPI VPA"
                        onClick={() => void handleCopy('vpa', transaction.vpa!)}
                      >
                        {copiedField === 'vpa' ? (
                          <CheckOutlined sx={{ fontSize: 15 }} color="success" />
                        ) : (
                          <ContentCopyOutlined sx={{ fontSize: 15 }} />
                        )}
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Stack>
              </>
            )}

            {transaction.utrNumber && (
              <>
                <Divider />
                <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                  <Typography variant="body2" color="text.secondary">
                    UTR / Ref No.
                  </Typography>
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 600 }}>
                      {transaction.utrNumber}
                    </Typography>
                    <Tooltip title={copiedField === 'utr' ? 'Copied' : 'Copy UTR'}>
                      <IconButton
                        size="small"
                        aria-label="Copy UTR number"
                        onClick={() => void handleCopy('utr', transaction.utrNumber!)}
                      >
                        {copiedField === 'utr' ? (
                          <CheckOutlined sx={{ fontSize: 15 }} color="success" />
                        ) : (
                          <ContentCopyOutlined sx={{ fontSize: 15 }} />
                        )}
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Stack>
              </>
            )}

            {(transaction.rawSubject || transaction.rawSnippet) && (
              <>
                <Divider />
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={600} display="block" mb={0.5}>
                    RAW ALERT SNIPPET
                  </Typography>
                  <Paper sx={{ p: 1.5, bgcolor: 'background.default' }}>
                    {transaction.rawSubject && (
                      <Typography variant="caption" fontWeight={600} display="block" gutterBottom>
                        {transaction.rawSubject}
                      </Typography>
                    )}
                    {transaction.rawSnippet && (
                      <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                        {transaction.rawSnippet}
                      </Typography>
                    )}
                  </Paper>
                </Box>
              </>
            )}
          </Stack>

          <Button
            variant="contained"
            size="large"
            fullWidth
            startIcon={<AutoAwesomeOutlined />}
            onClick={() => {
              const prompt = `Tell me about my ₹${transaction.amount} ${transaction.paymentMode} payment to ${transaction.merchant} from ${transaction.bankName} on ${formatTransactionDate(transaction.transactionDate)}, and how it compares to my recent spending.`;
              onClose();
              onAskAi(prompt);
            }}
          >
            Ask AI About This Debit
          </Button>
        </Stack>
      )}
    </Drawer>
  );
};
