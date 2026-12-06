import React from 'react';
import {
  AccountBalanceOutlined,
  DarkModeOutlined,
  Google as GoogleIcon,
  LightModeOutlined,
  LockOutlined,
  MarkEmailReadOutlined,
  VerifiedUserOutlined,
} from '@mui/icons-material';
import {
  Alert,
  alpha,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { getGoogleLoginUrl } from '../api/client';
import { useThemeMode } from '../context/ThemeModeContext';

const SUPPORTED_BANKS = [
  'HDFC Bank',
  'ICICI Bank',
  'SBI',
  'Axis Bank',
  'Kotak',
  'IndusInd',
  'Yes Bank',
  'IDFC First',
  'Bank of Baroda',
  'PNB',
  'Canara Bank',
  'Federal Bank',
  'AU SFB',
  '+50 more Indian banks',
];

const ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    'Google OAuth credentials are not configured yet. Add your real GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to server/.env and restart the server.',
  missing_gmail_scope:
    'Gmail read-only permission was not granted. On the Google consent screen, please check the box allowing DebitTrack to view your email messages (and ensure gmail.readonly is added under Google Auth Platform → Data Access).',
  access_denied: 'Google sign-in was cancelled. Please grant read-only Gmail access to continue.',
  invalid_oauth_state: 'Security verification failed during sign-in. Please try again.',
  missing_access_token: 'Google did not return an access token. Please try again.',
  missing_profile_info: 'Could not retrieve your Google email profile.',
  oauth_exchange_failed: 'Failed to complete Google OAuth handshake. Check server credentials.',
};

export const LoginPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { mode, toggleMode } = useThemeMode();
  const errorCode = searchParams.get('error');
  const errorMessage = errorCode
    ? ERROR_MESSAGES[errorCode] ?? `Sign-in failed (${errorCode}). Please try again.`
    : null;

  const handleGoogleSignIn = () => {
    window.location.href = getGoogleLoginUrl();
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        bgcolor: 'background.default',
        backgroundImage: (theme) =>
          `radial-gradient(circle at top right, ${alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.16 : 0.08)}, transparent 45%)`,
        py: 4,
      }}
    >
      <Container maxWidth="sm">
        <Paper sx={{ p: { xs: 3, sm: 5 }, borderRadius: 3 }}>
          <Stack spacing={3}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: 2.5,
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AccountBalanceOutlined />
                </Box>
                <Box>
                  <Typography variant="h5" fontWeight={700} color="text.primary">
                    DebitTrack
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Automated UPI &amp; Bank Deduction Tracker
                  </Typography>
                </Box>
              </Stack>

              <Tooltip title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
                <IconButton onClick={toggleMode} size="small" aria-label="Toggle color mode">
                  {mode === 'dark' ? (
                    <LightModeOutlined fontSize="small" />
                  ) : (
                    <DarkModeOutlined fontSize="small" />
                  )}
                </IconButton>
              </Tooltip>
            </Stack>

            <Box>
              <Typography variant="h4" gutterBottom sx={{ fontSize: { xs: '1.6rem', sm: '1.9rem' } }}>
                Sign in with Google to Sync Bank Alerts
              </Typography>
              <Typography variant="body1" color="text.secondary">
                Automatically detect UPI, card, NEFT/IMPS, and bank account deductions directly
                from your Indian bank alert emails—without manual entry or bank passwords.
              </Typography>
            </Box>

            {errorMessage && (
              <Alert severity="error" variant="outlined">
                {errorMessage}
              </Alert>
            )}

            <Button
              variant="contained"
              size="large"
              fullWidth
              startIcon={<GoogleIcon />}
              onClick={handleGoogleSignIn}
              sx={{ py: 1.5, fontSize: '1rem' }}
            >
              Sign in with Google
            </Button>

            <Divider />

            <Stack spacing={2}>
              <Typography variant="subtitle2" color="text.primary" fontWeight={600}>
                Privacy &amp; Read-Only Access
              </Typography>

              <Stack direction="row" spacing={1.5} alignItems="flex-start">
                <MarkEmailReadOutlined color="primary" fontSize="small" sx={{ mt: 0.3 }} />
                <Typography variant="body2" color="text.secondary">
                  <strong>Read-only Gmail scope (gmail.readonly):</strong> DebitTrack only queries
                  bank alert senders and never sends, modifies, or deletes emails.
                </Typography>
              </Stack>

              <Stack direction="row" spacing={1.5} alignItems="flex-start">
                <LockOutlined color="primary" fontSize="small" sx={{ mt: 0.3 }} />
                <Typography variant="body2" color="text.secondary">
                  <strong>Encrypted at rest:</strong> OAuth access and refresh tokens are encrypted
                  with AES-256-GCM before storage in MongoDB.
                </Typography>
              </Stack>

              <Stack direction="row" spacing={1.5} alignItems="flex-start">
                <VerifiedUserOutlined color="primary" fontSize="small" sx={{ mt: 0.3 }} />
                <Typography variant="body2" color="text.secondary">
                  <strong>Strict debit detection:</strong> OTPs, credit alerts, and promotional
                  emails are automatically filtered out.
                </Typography>
              </Stack>
            </Stack>

            <Box>
              <Typography variant="caption" color="text.secondary" display="block" gutterBottom>
                Supported Indian Bank Alert Senders
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                {SUPPORTED_BANKS.map((bank) => (
                  <Chip key={bank} label={bank} size="small" variant="outlined" />
                ))}
              </Box>
            </Box>
          </Stack>
        </Paper>
      </Container>
    </Box>
  );
};
