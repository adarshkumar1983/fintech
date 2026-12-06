import React, { useState } from 'react';
import {
  AccountBalanceOutlined,
  ClearAllOutlined,
  CreditCardOutlined,
  FilterListOutlined,
  InboxOutlined,
  MailOutline,
  QrCode2Outlined,
  SearchOutlined,
  SmsOutlined,
  SwapHorizOutlined,
  SyncOutlined,
} from '@mui/icons-material';
import {
  Autocomplete,
  Badge,
  Box,
  Button,
  Chip,
  Collapse,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  BankDirectoryItem,
  PaginationInfo,
  PaymentMode,
  TransactionItem,
  TransactionQueryFilters,
} from '../types';
import { formatINR, formatTransactionDate } from '../utils/formatters';

interface TransactionsTableProps {
  transactions: TransactionItem[];
  pagination: PaginationInfo;
  banks: BankDirectoryItem[];
  filters: TransactionQueryFilters;
  loading: boolean;
  syncing: boolean;
  onFiltersChange: (next: Partial<TransactionQueryFilters>) => void;
  onResetFilters: () => void;
  onSyncNow: () => void;
  onOpenBankDirectory: () => void;
  onSelectTransaction?: (txn: TransactionItem) => void;
}

const MODE_COLORS: Record<PaymentMode, 'primary' | 'secondary' | 'warning' | 'default'> = {
  UPI: 'primary',
  Card: 'secondary',
  'NEFT/IMPS': 'warning',
  'Bank Transfer': 'default',
};

const MODE_ICONS: Record<PaymentMode, React.ReactNode> = {
  UPI: <QrCode2Outlined fontSize="small" />,
  Card: <CreditCardOutlined fontSize="small" />,
  'NEFT/IMPS': <SwapHorizOutlined fontSize="small" />,
  'Bank Transfer': <AccountBalanceOutlined fontSize="small" />,
};

export const TransactionsTable: React.FC<TransactionsTableProps> = ({
  transactions,
  pagination,
  banks,
  filters,
  loading,
  syncing,
  onFiltersChange,
  onResetFilters,
  onSyncNow,
  onOpenBankDirectory,
  onSelectTransaction,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [filtersOpen, setFiltersOpen] = useState(false);

  const selectedBankOption =
    banks.find((b) => b.name === filters.bank) ?? null;

  const activeAdvancedFilterCount = [
    filters.bank !== 'all',
    filters.paymentMode !== 'all',
    Boolean(filters.startDate),
    Boolean(filters.endDate),
    Boolean(filters.minAmount),
    Boolean(filters.maxAmount),
  ].filter(Boolean).length;

  const hasActiveFilters = Boolean(filters.search || activeAdvancedFilterCount > 0);

  const handleSort = (field: TransactionQueryFilters['sortBy']) => {
    const isSame = filters.sortBy === field;
    onFiltersChange({
      sortBy: field,
      sortOrder: isSame && filters.sortOrder === 'desc' ? 'asc' : 'desc',
      page: 1,
    });
  };

  return (
    <Paper sx={{ overflow: 'hidden' }}>
      <Box sx={{ p: { xs: 2, sm: 2.5 }, borderBottom: 1, borderColor: 'divider' }}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          spacing={1.5}
          mb={2}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" noWrap>
              {isMobile ? 'Deductions' : 'Detected Deductions'}
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ display: { xs: 'none', sm: 'block' } }}
            >
              Search, filter, and sort UPI, card, and bank account debits parsed from Gmail &amp; SMS.
            </Typography>
          </Box>
          {isMobile ? (
            <Stack direction="row" spacing={0.75} alignItems="center" flexShrink={0}>
              <Tooltip title={`All Banks (${banks.length})`}>
                <IconButton
                  size="small"
                  onClick={onOpenBankDirectory}
                  aria-label="All Banks"
                  sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}
                >
                  <AccountBalanceOutlined fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Filter transactions">
                <IconButton
                  size="small"
                  color={filtersOpen || activeAdvancedFilterCount > 0 ? 'primary' : 'default'}
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  aria-label="Filters"
                  aria-expanded={filtersOpen}
                  sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}
                >
                  <Badge badgeContent={activeAdvancedFilterCount} color="primary">
                    <FilterListOutlined fontSize="small" />
                  </Badge>
                </IconButton>
              </Tooltip>
              {hasActiveFilters && (
                <Tooltip title="Clear filters">
                  <IconButton
                    size="small"
                    onClick={onResetFilters}
                    aria-label="Clear filters"
                    sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}
                  >
                    <ClearAllOutlined fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </Stack>
          ) : (
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button
                size="small"
                variant="outlined"
                startIcon={<AccountBalanceOutlined />}
                onClick={onOpenBankDirectory}
              >
                All Banks ({banks.length})
              </Button>
              {hasActiveFilters && (
                <Button
                  size="small"
                  startIcon={<ClearAllOutlined />}
                  onClick={onResetFilters}
                >
                  Clear
                </Button>
              )}
            </Stack>
          )}
        </Stack>

        <Stack spacing={1.5}>
          <TextField
            size="small"
            fullWidth
            placeholder="Search merchant, VPA, UTR, or bank..."
            value={filters.search}
            onChange={(e) => onFiltersChange({ search: e.target.value, page: 1 })}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlined fontSize="small" color="action" />
                </InputAdornment>
              ),
            }}
          />

          <Collapse in={!isMobile || filtersOpen}>
            <Stack
              direction={{ xs: 'column', lg: 'row' }}
              spacing={1.5}
              sx={{ pt: isMobile ? 0.5 : 0 }}
            >
              <Autocomplete
                size="small"
                options={banks}
                value={selectedBankOption}
                onChange={(_e, option) =>
                  onFiltersChange({ bank: option ? option.name : 'all', page: 1 })
                }
                getOptionLabel={(option) => option.name}
                groupBy={(option) => option.category}
                filterOptions={(options, state) => {
                  const q = state.inputValue.trim().toLowerCase();
                  if (!q) return options;
                  return options.filter(
                    (o) =>
                      o.name.toLowerCase().includes(q) ||
                      o.shortName.toLowerCase().includes(q) ||
                      o.category.toLowerCase().includes(q) ||
                      o.senderKeywords.some((kw) => kw.toLowerCase().includes(q))
                  );
                }}
                sx={{ minWidth: { xs: '100%', lg: 240 }, flex: 1 }}
                renderInput={(params) => (
                  <TextField {...params} label="Search / Filter Bank" placeholder="All Banks" />
                )}
                renderOption={(props, option) => (
                  <li {...props} key={option.name}>
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      width="100%"
                      spacing={1}
                    >
                      <Typography variant="body2" noWrap>
                        {option.name}
                      </Typography>
                      {option.transactionCount > 0 && (
                        <Chip
                          label={option.transactionCount}
                          size="small"
                          color="primary"
                          sx={{ height: 18, fontSize: '0.7rem' }}
                        />
                      )}
                    </Stack>
                  </li>
                )}
              />

              <FormControl size="small" sx={{ minWidth: { xs: '100%', lg: 150 } }}>
                <InputLabel>Mode</InputLabel>
                <Select
                  label="Mode"
                  value={filters.paymentMode}
                  onChange={(e) =>
                    onFiltersChange({ paymentMode: e.target.value, page: 1 })
                  }
                >
                  <MenuItem value="all">All Modes</MenuItem>
                  <MenuItem value="UPI">UPI</MenuItem>
                  <MenuItem value="Card">Card</MenuItem>
                  <MenuItem value="NEFT/IMPS">NEFT/IMPS</MenuItem>
                  <MenuItem value="Bank Transfer">Bank Transfer</MenuItem>
                </Select>
              </FormControl>

              <Stack direction="row" spacing={1.5} sx={{ width: { xs: '100%', lg: 'auto' } }}>
                <TextField
                  size="small"
                  type="date"
                  label="From"
                  value={filters.startDate}
                  onChange={(e) => onFiltersChange({ startDate: e.target.value, page: 1 })}
                  InputLabelProps={{ shrink: true }}
                  sx={{ flex: 1, minWidth: 130 }}
                />

                <TextField
                  size="small"
                  type="date"
                  label="To"
                  value={filters.endDate}
                  onChange={(e) => onFiltersChange({ endDate: e.target.value, page: 1 })}
                  InputLabelProps={{ shrink: true }}
                  sx={{ flex: 1, minWidth: 130 }}
                />
              </Stack>

              <Stack direction="row" spacing={1.5} sx={{ width: { xs: '100%', lg: 'auto' } }}>
                <TextField
                  size="small"
                  type="number"
                  label="Min ₹"
                  inputProps={{ min: 0, step: 'any' }}
                  value={filters.minAmount}
                  onChange={(e) => onFiltersChange({ minAmount: e.target.value, page: 1 })}
                  sx={{ flex: 1, width: { lg: 105 } }}
                />

                <TextField
                  size="small"
                  type="number"
                  label="Max ₹"
                  inputProps={{ min: 0, step: 'any' }}
                  value={filters.maxAmount}
                  onChange={(e) => onFiltersChange({ maxAmount: e.target.value, page: 1 })}
                  sx={{ flex: 1, width: { lg: 105 } }}
                />
              </Stack>
            </Stack>
          </Collapse>
        </Stack>
      </Box>

      {isMobile ? (
        <Box sx={{ p: 1.5 }}>
          {loading ? (
            <Stack spacing={1.25}>
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={`mob-skel-${idx}`} variant="rounded" height={88} />
              ))}
            </Stack>
          ) : transactions.length === 0 ? (
            <Stack spacing={1.5} alignItems="center" py={5} px={2} textAlign="center">
              <InboxOutlined sx={{ fontSize: 42, color: 'text.disabled' }} />
              <Typography variant="subtitle1" fontWeight={600}>
                {hasActiveFilters
                  ? 'No matching deductions found'
                  : 'No bank debit alerts found yet'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {hasActiveFilters
                  ? 'Try clearing or widening your filters.'
                  : 'Tap "Sync Now" to scan your Gmail inbox or add an SMS.'}
              </Typography>
              {hasActiveFilters ? (
                <Button variant="outlined" size="small" onClick={onResetFilters}>
                  Reset Filters
                </Button>
              ) : (
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<SyncOutlined />}
                  disabled={syncing}
                  onClick={onSyncNow}
                >
                  {syncing ? 'Syncing...' : 'Sync Now'}
                </Button>
              )}
            </Stack>
          ) : (
            <Stack spacing={1.25}>
              {transactions.map((txn) => (
                <Paper
                  key={txn._id}
                  role={onSelectTransaction ? 'button' : undefined}
                  tabIndex={onSelectTransaction ? 0 : undefined}
                  onClick={() => onSelectTransaction?.(txn)}
                  onKeyDown={(e) => {
                    if (onSelectTransaction && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onSelectTransaction(txn);
                    }
                  }}
                  sx={{
                    p: 1.75,
                    bgcolor: 'background.paper',
                    cursor: onSelectTransaction ? 'pointer' : 'default',
                    '&:hover': onSelectTransaction ? { borderColor: 'primary.main' } : undefined,
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                      outlineOffset: 2,
                    },
                  }}
                >
                  <Stack spacing={1}>
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      spacing={1.25}
                    >
                      <Stack direction="row" spacing={1.25} alignItems="center" minWidth={0}>
                        <Tooltip title={txn.paymentMode}>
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
                              flexShrink: 0,
                            }}
                          >
                            {MODE_ICONS[txn.paymentMode]}
                          </Box>
                        </Tooltip>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" fontWeight={700} noWrap>
                            {txn.merchant}
                          </Typography>
                          {txn.vpa && (
                            <Typography variant="caption" color="text.secondary" noWrap display="block">
                              {txn.vpa}
                            </Typography>
                          )}
                        </Box>
                      </Stack>
                      <Typography
                        variant="body1"
                        fontWeight={700}
                        color="error.main"
                        sx={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                      >
                        -{formatINR(txn.amount)}
                      </Typography>
                    </Stack>

                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {txn.bankName}
                        {txn.accountLast4 ? ` · ••${txn.accountLast4}` : ''} ·{' '}
                        {formatTransactionDate(txn.transactionDate)}
                      </Typography>
                      <Tooltip
                        title={
                          txn.source === 'SMS_WEBHOOK'
                            ? 'Auto Mobile SMS'
                            : txn.source === 'SMS_MANUAL'
                              ? 'Pasted SMS'
                              : 'Gmail Alert'
                        }
                      >
                        <Box sx={{ color: 'text.secondary', display: 'flex', alignItems: 'center' }}>
                          {txn.source && txn.source !== 'GMAIL' ? (
                            <SmsOutlined sx={{ fontSize: 15 }} color="info" />
                          ) : (
                            <MailOutline sx={{ fontSize: 15 }} />
                          )}
                        </Box>
                      </Tooltip>
                    </Stack>

                    {txn.utrNumber && (
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <Typography
                          variant="caption"
                          sx={{
                            fontFamily: 'monospace',
                            bgcolor: 'action.hover',
                            border: 1,
                            borderColor: 'divider',
                            px: 0.75,
                            py: 0.2,
                            borderRadius: 1,
                            fontSize: '0.7rem',
                          }}
                        >
                          UTR {txn.utrNumber}
                        </Typography>
                      </Stack>
                    )}
                  </Stack>
                </Paper>
              ))}
            </Stack>
          )}
        </Box>
      ) : (
        <TableContainer>
        <Table sx={{ minWidth: 780 }}>
          <TableHead
            sx={{
              bgcolor: (theme) =>
                theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
            }}
          >
            <TableRow>
              <TableCell>
                <TableSortLabel
                  active={filters.sortBy === 'transactionDate'}
                  direction={
                    filters.sortBy === 'transactionDate' ? filters.sortOrder : 'desc'
                  }
                  onClick={() => handleSort('transactionDate')}
                >
                  Date
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={filters.sortBy === 'merchant'}
                  direction={
                    filters.sortBy === 'merchant' ? filters.sortOrder : 'asc'
                  }
                  onClick={() => handleSort('merchant')}
                >
                  Merchant / Payee
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={filters.sortBy === 'bankName'}
                  direction={
                    filters.sortBy === 'bankName' ? filters.sortOrder : 'asc'
                  }
                  onClick={() => handleSort('bankName')}
                >
                  Bank
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={filters.sortBy === 'paymentMode'}
                  direction={
                    filters.sortBy === 'paymentMode' ? filters.sortOrder : 'asc'
                  }
                  onClick={() => handleSort('paymentMode')}
                >
                  Payment Mode
                </TableSortLabel>
              </TableCell>
              <TableCell>UTR Number</TableCell>
              <TableCell align="right">
                <TableSortLabel
                  active={filters.sortBy === 'amount'}
                  direction={
                    filters.sortBy === 'amount' ? filters.sortOrder : 'desc'
                  }
                  onClick={() => handleSort('amount')}
                >
                  Amount
                </TableSortLabel>
              </TableCell>
            </TableRow>
          </TableHead>

          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <TableRow key={`skeleton-${idx}`}>
                  <TableCell colSpan={6}>
                    <Skeleton height={34} />
                  </TableCell>
                </TableRow>
              ))
            ) : transactions.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 7 }}>
                  <Stack spacing={1.5} alignItems="center" maxWidth={420} mx="auto">
                    <InboxOutlined sx={{ fontSize: 44, color: 'text.disabled' }} />
                    <Typography variant="subtitle1" fontWeight={600}>
                      {hasActiveFilters
                        ? 'No matching deductions found'
                        : 'No bank debit alerts found yet'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {hasActiveFilters
                        ? 'Try clearing or widening your search, date range, or amount filters.'
                        : 'Click "Sync Now" to scan your Gmail inbox for Indian bank UPI, card, and account debit alerts.'}
                    </Typography>
                    {hasActiveFilters ? (
                      <Button variant="outlined" size="small" onClick={onResetFilters}>
                        Reset Filters
                      </Button>
                    ) : (
                      <Button
                        variant="contained"
                        size="small"
                        startIcon={<SyncOutlined />}
                        disabled={syncing}
                        onClick={onSyncNow}
                      >
                        {syncing ? 'Syncing Inbox...' : 'Sync Now'}
                      </Button>
                    )}
                  </Stack>
                </TableCell>
              </TableRow>
            ) : (
              transactions.map((txn) => (
                <TableRow
                  key={txn._id}
                  hover
                  tabIndex={onSelectTransaction ? 0 : undefined}
                  onClick={() => onSelectTransaction?.(txn)}
                  onKeyDown={(e) => {
                    if (onSelectTransaction && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onSelectTransaction(txn);
                    }
                  }}
                  sx={{
                    cursor: onSelectTransaction ? 'pointer' : 'default',
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                      outlineOffset: -2,
                    },
                  }}
                >
                  <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>
                    <Typography variant="body2" color="text.secondary">
                      {formatTransactionDate(txn.transactionDate)}
                    </Typography>
                    {txn.source && txn.source !== 'GMAIL' && (
                      <Chip
                        label={txn.source === 'SMS_WEBHOOK' ? 'Mobile SMS' : 'Pasted SMS'}
                        size="small"
                        variant="outlined"
                        color="info"
                        sx={{ mt: 0.4, height: 18, fontSize: '0.68rem' }}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>
                      {txn.merchant}
                    </Typography>
                    {txn.vpa && (
                      <Typography variant="caption" color="text.secondary">
                        {txn.vpa}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{txn.bankName}</Typography>
                    {txn.accountLast4 && (
                      <Typography variant="caption" color="text.secondary">
                        ••{txn.accountLast4}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={txn.paymentMode}
                      size="small"
                      color={MODE_COLORS[txn.paymentMode]}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    {txn.utrNumber ? (
                      <Typography
                        variant="caption"
                        sx={{
                          fontFamily: 'monospace',
                          bgcolor: 'action.hover',
                          border: 1,
                          borderColor: 'divider',
                          px: 1,
                          py: 0.4,
                          borderRadius: 1,
                        }}
                      >
                        {txn.utrNumber}
                      </Typography>
                    ) : (
                      <Typography variant="caption" color="text.disabled">
                        —
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <Typography
                      variant="body2"
                      fontWeight={700}
                      color="error.main"
                      sx={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      -{formatINR(txn.amount)}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
      )}

      <TablePagination
        component="div"
        count={pagination.totalCount}
        page={Math.max(0, pagination.page - 1)}
        onPageChange={(_e, newPage) => onFiltersChange({ page: newPage + 1 })}
        rowsPerPage={filters.limit}
        onRowsPerPageChange={(e) =>
          onFiltersChange({
            limit: Number.parseInt(e.target.value, 10) || 20,
            page: 1,
          })
        }
        rowsPerPageOptions={[10, 20, 50]}
        labelRowsPerPage={isMobile ? 'Rows:' : 'Rows per page:'}
      />
    </Paper>
  );
};
