import React, { useEffect, useState } from 'react';
import {
  AndroidOutlined,
  Apple as AppleIcon,
  CloseOutlined,
  ContentCopyOutlined,
  DownloadOutlined,
  RefreshOutlined,
  SmsOutlined,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import axios from 'axios';
import {
  downloadIosShortcutBlob,
  fetchSmsConfig,
  pasteBankSms,
  regenerateSmsToken,
} from '../api/client';
import { SmsConfigResponse } from '../types';

interface MobileSmsDialogProps {
  open: boolean;
  onClose: () => void;
  onTransactionCreated: (message: string) => Promise<void> | void;
}

const SAMPLE_SMS =
  'Sent Rs.1500.00 From HDFC Bank A/C *4821 To Rahul Kumar On 01/12/26 Ref 433512345678';

export const MobileSmsDialog: React.FC<MobileSmsDialogProps> = ({
  open,
  onClose,
  onTransactionCreated,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [tab, setTab] = useState<'paste' | 'automation'>('paste');

  // Paste SMS state
  const [smsBody, setSmsBody] = useState('');
  const [smsSender, setSmsSender] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  // Webhook config state
  const [smsConfig, setSmsConfig] = useState<SmsConfigResponse | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [downloadingShortcut, setDownloadingShortcut] = useState(false);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [automationError, setAutomationError] = useState<string | null>(null);
  const [customBaseUrl, setCustomBaseUrl] = useState(() => {
    try {
      return localStorage.getItem('debittrack_tunnel_url') ?? '';
    } catch {
      return '';
    }
  });
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const loadConfig = React.useCallback(async () => {
    setLoadingConfig(true);
    try {
      const data = await fetchSmsConfig();
      setSmsConfig(data);
    } catch {
      // ignore
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setPasteError(null);
      setShortcutError(null);
      setAutomationError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || tab !== 'automation') return;
    void loadConfig();
    const interval = window.setInterval(() => {
      fetchSmsConfig()
        .then((data) => setSmsConfig(data))
        .catch(() => { });
    }, 5000);
    return () => window.clearInterval(interval);
  }, [open, tab, loadConfig]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard blocked in non-HTTPS context; ignore silently
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    setAutomationError(null);
    try {
      const updated = await regenerateSmsToken();
      setSmsConfig(updated);
    } catch {
      setAutomationError('Failed to regenerate SMS ingest token. Please try again.');
    } finally {
      setRegenerating(false);
    }
  };

  const resolvedWebhookUrl = React.useMemo(() => {
    const cleanBase = customBaseUrl.trim().replace(/\/+$/, '');
    if (cleanBase) {
      return cleanBase.endsWith('/api/transactions/ingest-sms')
        ? cleanBase
        : `${cleanBase}/api/transactions/ingest-sms`;
    }
    return smsConfig?.lanWebhookUrl ?? smsConfig?.webhookUrl ?? '';
  }, [customBaseUrl, smsConfig]);

  const handleTestWebhook = async () => {
    if (!smsConfig?.ingestToken) return;
    setTestingWebhook(true);
    setAutomationError(null);
    try {
      const res = await fetch('/api/transactions/ingest-sms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-ingest-token': smsConfig.ingestToken,
        },
        body: JSON.stringify({
          sender: 'AD-HDFCBK',
          body: `Sent Rs.125.00 From HDFC Bank A/C *4821 To Test Merchant On 03/12/26 Ref ${Date.now().toString().slice(-12)}`,
        }),
      });
      const text = await res.text();
      let data: { message?: string } = {};
      try {
        data = JSON.parse(text) as { message?: string };
      } catch {
        // non-JSON response
      }
      await loadConfig();
      if (res.ok) {
        await onTransactionCreated(data.message ?? 'Test webhook succeeded.');
      } else {
        setAutomationError(data.message ?? `Test webhook failed (HTTP ${res.status}).`);
      }
    } catch {
      setAutomationError('Network error while sending test webhook.');
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleDownloadShortcut = async () => {
    const trimmedCustom = customBaseUrl.trim();
    if (trimmedCustom && !/^https?:\/\//i.test(trimmedCustom)) {
      setShortcutError('Tunnel URL must start with http:// or https://');
      return;
    }

    setDownloadingShortcut(true);
    setShortcutError(null);
    try {
      const blob = await downloadIosShortcutBlob(resolvedWebhookUrl);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'DebitTrack-SMS-Ingest.shortcut';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        if (err.response?.status === 401) {
          setShortcutError(
            'Please sign in first before downloading the personalized Apple Shortcut.'
          );
        } else {
          let serverMsg: string | undefined;
          if (err.response?.data instanceof Blob) {
            try {
              const parsed = JSON.parse(await err.response.data.text()) as { message?: string };
              serverMsg = parsed.message;
            } catch {
              // ignore non-JSON blob error
            }
          }
          setShortcutError(
            serverMsg || 'Failed to generate a signed Apple Shortcut on the server.'
          );
        }
      } else {
        setShortcutError('Failed to download Apple Shortcut.');
      }
    } finally {
      setDownloadingShortcut(false);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsBody.trim()) return;

    setSubmitting(true);
    setPasteError(null);
    try {
      const res = await pasteBankSms({
        body: smsBody,
        ...(smsSender.trim() ? { sender: smsSender.trim() } : {}),
      });
      setSmsBody('');
      setSmsSender('');
      await onTransactionCreated(res.message);
      onClose();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const msg = (err.response?.data as { message?: string } | undefined)?.message;
        setPasteError(msg || 'Could not parse this SMS as a debit alert.');
      } else {
        setPasteError('Failed to save pasted SMS.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth fullScreen={isMobile}>
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Stack direction="row" spacing={1.25} alignItems="center">
            <SmsOutlined color="primary" />
            <Box>
              <Typography variant="h6">Mobile SMS &amp; Urgent Payment Sync</Typography>
              <Typography variant="caption" color="text.secondary">
                Log instant Android &amp; iOS bank SMS alerts without waiting for email
              </Typography>
            </Box>
          </Stack>
          <IconButton onClick={onClose} size="small" aria-label="Close">
            <CloseOutlined fontSize="small" />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent dividers>
        <Tabs
          value={tab}
          onChange={(_e, val: 'paste' | 'automation') => setTab(val)}
          variant={isMobile ? 'fullWidth' : 'standard'}
          sx={{ borderBottom: 1, borderColor: 'divider', mb: 2.5 }}
        >
          <Tab value="paste" label="Paste Bank SMS" sx={{ textTransform: 'none' }} />
          <Tab
            value="automation"
            label="Android & iOS Auto-Sync"
            sx={{ textTransform: 'none' }}
          />
        </Tabs>

        {tab === 'paste' ? (
          <Box component="form" onSubmit={(e) => void handlePasteSubmit(e)}>
            <Stack spacing={2}>
              <Typography variant="body2" color="text.secondary">
                Made an urgent UPI/IMPS payment and only got an SMS? Paste the SMS text below—it
                auto-deduplicates by UTR if the bank email arrives later.
              </Typography>

              {pasteError && <Alert severity="error">{pasteError}</Alert>}

              <TextField
                label="Bank SMS Text"
                placeholder="Paste SMS e.g. Sent Rs.1500.00 From HDFC Bank A/C *4821 To Rahul Kumar..."
                multiline
                minRows={3}
                fullWidth
                required
                value={smsBody}
                onChange={(e) => setSmsBody(e.target.value)}
              />

              <TextField
                label="Sender ID (optional)"
                placeholder="e.g. AD-HDFCBK, VK-ICICIB, JX-SBIINB"
                size="small"
                fullWidth
                value={smsSender}
                onChange={(e) => setSmsSender(e.target.value)}
              />

              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Button
                  size="small"
                  onClick={() => {
                    setSmsBody(SAMPLE_SMS);
                    setSmsSender('AD-HDFCBK');
                    setPasteError(null);
                  }}
                >
                  Fill Sample SMS
                </Button>

                <Stack direction="row" spacing={1}>
                  <Button onClick={onClose} color="inherit">
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={submitting || !smsBody.trim()}
                    startIcon={
                      submitting ? <CircularProgress size={16} color="inherit" /> : undefined
                    }
                  >
                    {submitting ? 'Parsing...' : 'Parse & Add Debit'}
                  </Button>
                </Stack>
              </Stack>
            </Stack>
          </Box>
        ) : (
          <Stack spacing={2.25}>
            {loadingConfig ? (
              <Box sx={{ py: 4, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={28} />
              </Box>
            ) : (
              <>
                <Alert
                  severity={
                    !smsConfig?.lastSmsWebhook
                      ? 'info'
                      : smsConfig.lastSmsWebhook.status === 'CREATED' ||
                        smsConfig.lastSmsWebhook.status === 'DUPLICATE'
                        ? 'success'
                        : 'warning'
                  }
                  variant="outlined"
                  action={
                    <Button
                      size="small"
                      color="inherit"
                      onClick={() => void loadConfig()}
                      startIcon={<RefreshOutlined fontSize="small" />}
                    >
                      Refresh
                    </Button>
                  }
                >
                  {smsConfig?.lastSmsWebhook ? (
                    <>
                      <strong>
                        Last Webhook Hit (
                        {new Date(smsConfig.lastSmsWebhook.receivedAt).toLocaleTimeString('en-IN')}
                        ): {smsConfig.lastSmsWebhook.status}
                      </strong>
                      <br />
                      {smsConfig.lastSmsWebhook.message}
                      {smsConfig.lastSmsWebhook.preview && (
                        <>
                          <br />
                          <Typography variant="caption" color="text.secondary">
                            Received: &ldquo;{smsConfig.lastSmsWebhook.preview}&rdquo;
                          </Typography>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <strong>No phone webhook requests received yet.</strong>
                      <br />
                      To verify your iPhone can reach this Mac on Wi-Fi, open{' '}
                      <code>
                        {(smsConfig?.lanWebhookUrl ?? '').replace(
                          '/api/transactions/ingest-sms',
                          '/api/health'
                        )}
                      </code>{' '}
                      in iPhone Safari.
                    </>
                  )}
                </Alert>

                <Paper sx={{ p: 2, bgcolor: 'action.hover' }}>
                  <Stack spacing={1.5}>
                    <TextField
                      size="small"
                      fullWidth
                      label="Optional Tunnel / Public Base URL (e.g. https://xxxx.ngrok-free.app)"
                      placeholder="Leave blank for Wi-Fi LAN URL, or paste ngrok HTTPS URL for 4G/5G"
                      value={customBaseUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomBaseUrl(val);
                        try {
                          localStorage.setItem('debittrack_tunnel_url', val);
                        } catch {
                          // ignore
                        }
                      }}
                    />

                    <Box>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        ACTIVE WEBHOOK URL (POST JSON)
                      </Typography>
                      <Stack direction="row" alignItems="center" spacing={1} mt={0.25}>
                        <Typography
                          variant="body2"
                          sx={{ fontFamily: 'monospace', wordBreak: 'break-all', flex: 1 }}
                        >
                          {resolvedWebhookUrl}
                        </Typography>
                        <Tooltip title={copiedField === 'url' ? 'Copied!' : 'Copy URL'}>
                          <IconButton
                            size="small"
                            aria-label="Copy webhook URL"
                            onClick={() => void handleCopy('url', resolvedWebhookUrl)}
                          >
                            <ContentCopyOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Box>

                    <Box>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>
                        HEADER: x-ingest-token
                      </Typography>
                      <Stack direction="row" alignItems="center" spacing={1} mt={0.25}>
                        <Typography
                          variant="body2"
                          sx={{ fontFamily: 'monospace', wordBreak: 'break-all', flex: 1 }}
                        >
                          {smsConfig?.ingestToken ?? ''}
                        </Typography>
                        <Tooltip title={copiedField === 'token' ? 'Copied!' : 'Copy Token'}>
                          <IconButton
                            size="small"
                            aria-label="Copy ingest token"
                            onClick={() =>
                              void handleCopy('token', smsConfig?.ingestToken ?? '')
                            }
                          >
                            <ContentCopyOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Regenerate Token">
                          <IconButton
                            size="small"
                            aria-label="Regenerate ingest token"
                            disabled={regenerating}
                            onClick={() => void handleRegenerate()}
                          >
                            <RefreshOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Box>
                  </Stack>
                </Paper>

                <Divider />

                <Stack spacing={1.25}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <AppleIcon fontSize="small" />
                    <Typography variant="subtitle2" fontWeight={600}>
                      iOS One-Click Shortcut + Automation
                    </Typography>
                  </Stack>

                  {shortcutError && <Alert severity="error">{shortcutError}</Alert>}
                  {automationError && <Alert severity="error">{automationError}</Alert>}

                  {smsConfig?.shortcutSigningSupported === false && (
                    <Alert severity="info" variant="outlined">
                      <strong>Cloud Server Notice (Linux):</strong> Generating signed{' '}
                      <code>.shortcut</code> files requires macOS tools unavailable on cloud Linux
                      hosts. If you already imported <strong>DebitTrack-SMS-Ingest</strong> on your
                      iPhone, just edit its first <strong>Text</strong> box (Webhook URL) to the
                      URL above—or build it in 30 seconds in iPhone Shortcuts using{' '}
                      <code>Get Contents of URL</code> (POST JSON, header{' '}
                      <code>x-ingest-token</code>, body <code>{"{\"body\": Shortcut Input}"}</code>
                      ).
                    </Alert>
                  )}

                  <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                    {smsConfig?.shortcutSigningSupported !== false && (
                      <Button
                        variant="contained"
                        startIcon={
                          downloadingShortcut ? (
                            <CircularProgress size={16} color="inherit" />
                          ) : (
                            <DownloadOutlined />
                          )
                        }
                        disabled={downloadingShortcut}
                        onClick={() => void handleDownloadShortcut()}
                      >
                        {downloadingShortcut
                          ? 'Signing Shortcut...'
                          : 'Download Signed Apple Shortcut'}
                      </Button>
                    )}
                    <Button
                      variant={smsConfig?.shortcutSigningSupported === false ? 'contained' : 'outlined'}
                      disabled={testingWebhook || !smsConfig?.ingestToken}
                      onClick={() => void handleTestWebhook()}
                    >
                      {testingWebhook ? 'Sending Test...' : 'Send Test Webhook'}
                    </Button>
                  </Stack>

                  <Typography variant="body2" color="text.secondary">
                    {smsConfig?.shortcutSigningSupported === false ? (
                      <>
                        1. On iPhone Shortcuts, either edit your existing{' '}
                        <strong>DebitTrack-SMS-Ingest</strong> shortcut&apos;s{' '}
                        <strong>Webhook URL</strong> box to the URL above, or create a new
                        shortcut with <strong>Get Contents of URL</strong> (Method: POST, Header:{' '}
                        <code>x-ingest-token</code>, JSON field <code>body</code> ={' '}
                        <code>Shortcut Input</code>).
                        <br />
                        2. Open <strong>Shortcuts → Automation → + → Message</strong>, set{' '}
                        <em>Message Contains</em> <code>debited</code> / <code>Sent Rs</code> /{' '}
                        <code>spent</code> / <code>HSBC</code>, select <strong>Run Immediately</strong>
                        , and choose your shortcut with <strong>Input = Shortcut Input</strong>.
                      </>
                    ) : (
                      <>
                        1. Click <strong>Download Signed Apple Shortcut</strong> above and
                        double-click (or AirDrop to iPhone) → tap <strong>Add Shortcut</strong>. It
                        includes labeled <strong>Webhook URL</strong> and{' '}
                        <strong>Ingest Token</strong> boxes at the top so you can edit them anytime
                        in one tap.
                        <br />
                        2. On iPhone, open <strong>Shortcuts → Automation → + → Message</strong>,
                        set <em>Message Contains</em> <code>HSBC</code> (and separate automations
                        for <code>debited</code>, <code>Sent Rs</code>, and <code>spent</code>),
                        select <strong>Run Immediately</strong>, and choose{' '}
                        <strong>Run Shortcut → DebitTrack-SMS-Ingest</strong> with{' '}
                        <strong>Input = Shortcut Input</strong>.
                      </>
                    )}
                  </Typography>
                </Stack>

                <Stack spacing={1}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <AndroidOutlined fontSize="small" color="success" />
                    <Typography variant="subtitle2" fontWeight={600}>
                      Android Setup (SMS Forwarder / Tasker / Companion)
                    </Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    Configure any Android SMS-to-Webhook forwarder (or companion app) to POST
                    incoming bank SMS messages (matching <code>debited|spent|UPI|Sent Rs</code>) to
                    the Webhook URL above with header <code>x-ingest-token</code> and JSON:{' '}
                    <code>{`{"sender": "%from%", "body": "%text%"}`}</code>.
                  </Typography>
                </Stack>
              </>
            )}
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  );
};
