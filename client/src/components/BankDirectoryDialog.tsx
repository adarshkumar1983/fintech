import React, { useMemo, useState } from 'react';
import {
  AccountBalanceOutlined,
  CloseOutlined,
  SearchOutlined,
} from '@mui/icons-material';
import {
  alpha,
  Box,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { BankCategory, BankDirectoryItem } from '../types';
import { formatINR } from '../utils/formatters';

interface BankDirectoryDialogProps {
  open: boolean;
  onClose: () => void;
  banks: BankDirectoryItem[];
  selectedBank: string;
  onSelectBank: (bankName: string) => void;
}

const CATEGORIES: Array<'all' | BankCategory> = [
  'all',
  'Private Sector',
  'Public Sector',
  'Small Finance',
  'Payments Bank',
  'Foreign Bank',
  'Co-operative / Neo-Bank',
];

export const BankDirectoryDialog: React.FC<BankDirectoryDialogProps> = ({
  open,
  onClose,
  banks,
  selectedBank,
  onSelectBank,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | BankCategory>('all');

  const filteredBanks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return banks.filter((bank) => {
      if (category !== 'all' && bank.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        bank.name.toLowerCase().includes(q) ||
        bank.shortName.toLowerCase().includes(q) ||
        bank.category.toLowerCase().includes(q) ||
        bank.senderKeywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [banks, search, category]);

  const handleChooseBank = (bankName: string) => {
    onSelectBank(bankName);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth fullScreen={isMobile}>
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Stack direction="row" spacing={1.25} alignItems="center">
            <AccountBalanceOutlined color="primary" />
            <Box>
              <Typography variant="h6">Supported Indian Banks ({banks.length})</Typography>
              <Typography variant="caption" color="text.secondary">
                Search any bank by name, abbreviation, or Gmail sender domain and click to filter
              </Typography>
            </Box>
          </Stack>
          <IconButton onClick={onClose} size="small" aria-label="Close bank directory">
            <CloseOutlined fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={2}>
          <TextField
            fullWidth
            size="small"
            autoFocus
            placeholder="Search banks (e.g. HDFC, SBI, Bank of Baroda, Federal, AU, Airtel, Amex...)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlined fontSize="small" color="action" />
                </InputAdornment>
              ),
            }}
          />

          <Tabs
            value={category}
            onChange={(_e, val: 'all' | BankCategory) => setCategory(val)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ borderBottom: 1, borderColor: 'divider', minHeight: 40 }}
          >
            {CATEGORIES.map((cat) => (
              <Tab
                key={cat}
                value={cat}
                label={cat === 'all' ? `All (${banks.length})` : cat}
                sx={{ minHeight: 40, py: 0.75, textTransform: 'none', fontSize: '0.82rem' }}
              />
            ))}
          </Tabs>

          {filteredBanks.length === 0 ? (
            <Box sx={{ py: 5, textAlign: 'center' }}>
              <Typography variant="subtitle2" gutterBottom>
                No banks matched "{search}"
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Try searching with another bank name, abbreviation, or sender domain.
              </Typography>
            </Box>
          ) : (
            <Grid container spacing={1.5}>
              {filteredBanks.map((bank) => {
                const isSelected = selectedBank === bank.name;
                return (
                  <Grid item xs={12} sm={6} md={4} key={bank.name}>
                    <Paper
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`Filter by ${bank.name}`}
                      onClick={() => handleChooseBank(bank.name)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleChooseBank(bank.name);
                        }
                      }}
                      sx={{
                        p: 1.75,
                        cursor: 'pointer',
                        height: '100%',
                        borderColor: isSelected ? 'primary.main' : 'divider',
                        bgcolor: (theme) =>
                          isSelected
                            ? alpha(theme.palette.primary.main, 0.12)
                            : theme.palette.background.paper,
                        transition: 'border-color 0.15s, background-color 0.15s',
                        '&:hover': {
                          borderColor: 'primary.main',
                          bgcolor: 'action.hover',
                        },
                        '&:focus-visible': {
                          outline: '2px solid',
                          outlineColor: 'primary.main',
                          outlineOffset: 2,
                        },
                      }}
                    >
                      <Stack spacing={0.75}>
                        <Stack
                          direction="row"
                          justifyContent="space-between"
                          alignItems="flex-start"
                          spacing={1}
                        >
                          <Typography variant="body2" fontWeight={600} lineHeight={1.3}>
                            {bank.name}
                          </Typography>
                          {bank.transactionCount > 0 && (
                            <Chip
                              label={`${bank.transactionCount}`}
                              size="small"
                              color="primary"
                              sx={{ height: 20, fontSize: '0.7rem' }}
                            />
                          )}
                        </Stack>

                        <Typography variant="caption" color="text.secondary">
                          {bank.category} · {bank.senderKeywords[0]}
                        </Typography>

                        <Typography
                          variant="caption"
                          fontWeight={600}
                          color={bank.totalAmount > 0 ? 'error.main' : 'text.disabled'}
                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {bank.totalAmount > 0
                            ? `${formatINR(bank.totalAmount)} deducted`
                            : 'No debits synced yet'}
                        </Typography>
                      </Stack>
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
};
