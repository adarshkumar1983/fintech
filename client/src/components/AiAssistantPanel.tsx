import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AutoAwesomeOutlined,
  CheckOutlined,
  ContentCopyOutlined,
  DeleteSweepOutlined,
  KeyOutlined,
  RefreshOutlined,
  SendRounded,
  SettingsSuggestOutlined,
} from '@mui/icons-material';
import {
  Alert,
  alpha,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Skeleton,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import axios from 'axios';
import {
  clearAiHistory,
  fetchAiHistory,
  fetchAiStatus,
  sendAiChat,
} from '../api/client';
import {
  AiMessage,
  AiStatusResponse,
  AnalyticsDaysOption,
  TransactionAnalytics,
} from '../types';
import { formatINR } from '../utils/formatters';

interface AiAssistantPanelProps {
  days: AnalyticsDaysOption;
  onDaysChange: (days: AnalyticsDaysOption) => void;
  analytics: TransactionAnalytics | null;
  pendingPrompt: string | null;
  onPendingPromptConsumed: () => void;
  onUnauthorized: () => void;
}

const MAX_PROMPT_CHARS = 1500;

function renderFormattedInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <Box component="strong" key={idx} sx={{ fontWeight: 700 }}>
          {part.slice(2, -2)}
        </Box>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAssistantText({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <Stack spacing={0.75}>
      {lines.map((rawLine, index) => {
        const line = rawLine.trimEnd();
        if (!line.trim()) {
          return <Box key={index} sx={{ height: 4 }} />;
        }
        const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <Stack key={index} direction="row" spacing={1} alignItems="flex-start">
              <Typography
                component="span"
                variant="body2"
                color="primary.main"
                sx={{ fontWeight: 700, lineHeight: 1.6 }}
              >
                •
              </Typography>
              <Typography variant="body2" sx={{ lineHeight: 1.6, flex: 1 }}>
                {renderFormattedInline(bulletMatch[1] ?? '')}
              </Typography>
            </Stack>
          );
        }
        const numberedMatch = line.match(/^\s*(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <Stack key={index} direction="row" spacing={1} alignItems="flex-start">
              <Typography
                component="span"
                variant="body2"
                color="primary.main"
                sx={{ fontWeight: 600, minWidth: 20, lineHeight: 1.6 }}
              >
                {numberedMatch[1]}
              </Typography>
              <Typography variant="body2" sx={{ lineHeight: 1.6, flex: 1 }}>
                {renderFormattedInline(numberedMatch[2] ?? '')}
              </Typography>
            </Stack>
          );
        }
        return (
          <Typography key={index} variant="body2" sx={{ lineHeight: 1.65 }}>
            {renderFormattedInline(line)}
          </Typography>
        );
      })}
    </Stack>
  );
}

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  days,
  onDaysChange,
  analytics,
  pendingPrompt,
  onPendingPromptConsumed,
  onUnauthorized,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [loadingInit, setLoadingInit] = useState<boolean>(true);
  const [refreshingStatus, setRefreshingStatus] = useState<boolean>(false);
  const [initError, setInitError] = useState<string | null>(null);

  const [input, setInput] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [clearing, setClearing] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const loadInitial = useCallback(async () => {
    setLoadingInit(true);
    setInitError(null);
    try {
      const [statusData, historyData] = await Promise.all([
        fetchAiStatus(),
        fetchAiHistory(),
      ]);
      setStatus(statusData);
      setMessages(historyData.messages);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        onUnauthorized();
        return;
      }
      setInitError('Unable to reach the AI service right now. Please try again.');
    } finally {
      setLoadingInit(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, sending]);

  const suggestedPrompts = useMemo(() => {
    const topCategory = analytics?.byCategory[0]?.category;
    const topMerchant = analytics?.topMerchants[0]?.merchant;
    const bankCount = analytics?.byBank.length ?? 0;

    return [
      'Summarize where most of my money went in this period and highlight my biggest category.',
      topMerchant
        ? `Break down my payments to ${topMerchant} and suggest whether any spend looks high.`
        : 'Spot any recurring UPI or card charges and calculate my average debit size.',
      bankCount > 1
        ? 'Compare spending across my bank accounts and payment modes.'
        : 'Compare my UPI vs Card vs Bank Transfer spending.',
      topCategory
        ? `Give me 3 specific ways to optimize my ${topCategory} outflow.`
        : 'Give me 3 practical tips to reduce my weekly outflows based on my debits.',
    ];
  }, [analytics]);

  const handleRefreshStatus = async () => {
    setRefreshingStatus(true);
    setInitError(null);
    try {
      const statusData = await fetchAiStatus();
      setStatus(statusData);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        onUnauthorized();
        return;
      }
      setInitError('Could not verify server AI configuration.');
    } finally {
      setRefreshingStatus(false);
    }
  };

  const submitPrompt = useCallback(
    async (rawPrompt: string) => {
      const prompt = rawPrompt.trim();
      if (!prompt || sending) return;

      if (status && !status.configured) {
        setChatError(
          'Gemini AI is not configured on the server yet. Add GEMINI_API_KEY to server/.env and restart the server.'
        );
        return;
      }

      setChatError(null);
      setFailedPrompt(null);
      setSending(true);
      setInput('');

      const optimisticUserMsg: AiMessage = {
        role: 'user',
        content: prompt,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);

      try {
        const res = await sendAiChat({ message: prompt, days });
        setMessages(res.messages);
      } catch (err) {
        // Roll back the optimistic turn so failed/unconfigured turns do not look saved
        setMessages((prev) => prev.slice(0, -1));
        setFailedPrompt(prompt);

        if (axios.isAxiosError(err)) {
          if (err.response?.status === 401) {
            onUnauthorized();
            return;
          }
          const payload = err.response?.data as { error?: string; message?: string } | undefined;
          if (payload?.error === 'AI_NOT_CONFIGURED') {
            setStatus((prev) =>
              prev ? { ...prev, configured: false, missingEnvVar: 'GEMINI_API_KEY' } : prev
            );
          }
          setChatError(
            payload?.message || 'Failed to get an AI response. Please try again.'
          );
        } else {
          setChatError('Network error while contacting DebitTrack AI.');
        }
      } finally {
        setSending(false);
      }
    },
    [days, onUnauthorized, sending, status]
  );

  // Consume external prompt handoffs (e.g., "Ask AI about this debit" from TransactionDetailDrawer)
  useEffect(() => {
    if (!pendingPrompt || loadingInit) return;
    const text = pendingPrompt;
    onPendingPromptConsumed();

    if (status?.configured) {
      void submitPrompt(text);
    } else {
      setInput(text);
      inputRef.current?.focus();
    }
  }, [pendingPrompt, loadingInit, status?.configured, onPendingPromptConsumed, submitPrompt]);

  const handleClearHistory = async () => {
    if (clearing || sending || messages.length === 0) return;
    setClearing(true);
    setChatError(null);
    setFailedPrompt(null);
    try {
      await clearAiHistory();
      setMessages([]);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        onUnauthorized();
        return;
      }
      setChatError('Failed to clear conversation history. Please try again.');
    } finally {
      setClearing(false);
    }
  };

  const handleCopyReply = async (idx: number, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedIndex(idx);
      window.setTimeout(() => setCopiedIndex(null), 1800);
    } catch {
      // ignore clipboard errors on non-HTTPS origins
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitPrompt(input);
  };

  const periodTxnCount = analytics?.overview.transactionCount ?? 0;
  const periodTotal = analytics?.overview.totalSpent ?? 0;

  return (
    <Paper
      sx={{
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        minHeight: { xs: 520, sm: 580 },
      }}
    >
      {/* Header Bar */}
      <Box
        sx={{
          px: { xs: 2, sm: 3 },
          py: 2,
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: (t) =>
            alpha(t.palette.background.default, t.palette.mode === 'dark' ? 0.45 : 0.6),
        }}
      >
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', md: 'center' }}
          spacing={1.5}
        >
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: 2.5,
                bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.18 : 0.1),
                color: 'primary.main',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <AutoAwesomeOutlined fontSize="small" />
            </Box>
            <Box>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                <Typography variant="subtitle1" fontWeight={700}>
                  Spend Intelligence
                </Typography>
                {!loadingInit && status && (
                  <Chip
                    size="small"
                    variant="outlined"
                    color={status.configured ? 'success' : 'warning'}
                    label={
                      status.configured
                        ? `Gemini · ${status.model}`
                        : 'Setup Required'
                    }
                    sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600 }}
                  />
                )}
              </Stack>
              <Typography variant="caption" color="text.secondary">
                {analytics
                  ? `Grounded in ${periodTxnCount} debit${periodTxnCount === 1 ? '' : 's'} (${formatINR(periodTotal)})`
                  : 'Ask questions grounded in your synced bank & UPI debits'}
              </Typography>
            </Box>
          </Stack>

          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{ width: { xs: '100%', md: 'auto' }, justifyContent: 'space-between' }}
          >
            <ToggleButtonGroup
              size="small"
              exclusive
              value={days}
              onChange={(_e, val: AnalyticsDaysOption | null) => {
                if (val) onDaysChange(val);
              }}
              aria-label="AI analysis date range"
            >
              <ToggleButton value="7">7D</ToggleButton>
              <ToggleButton value="30">30D</ToggleButton>
              <ToggleButton value="90">90D</ToggleButton>
              <ToggleButton value="all">All</ToggleButton>
            </ToggleButtonGroup>

            <Tooltip title="Clear conversation history">
              <span>
                <IconButton
                  size="small"
                  onClick={() => void handleClearHistory()}
                  disabled={clearing || sending || messages.length === 0}
                  aria-label="Clear conversation history"
                  sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}
                >
                  {clearing ? (
                    <CircularProgress size={16} />
                  ) : (
                    <DeleteSweepOutlined fontSize="small" />
                  )}
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Stack>
      </Box>

      {/* Main Body */}
      <Box
        sx={{
          flex: 1,
          px: { xs: 2, sm: 3 },
          py: 2.5,
          overflowY: 'auto',
          maxHeight: { xs: '55vh', sm: 460 },
        }}
        aria-live="polite"
      >
        {loadingInit ? (
          <Stack spacing={2}>
            <Skeleton variant="rounded" height={56} width="72%" />
            <Skeleton variant="rounded" height={96} width="85%" />
            <Skeleton variant="rounded" height={48} width="60%" />
          </Stack>
        ) : initError ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => void loadInitial()}>
                Retry
              </Button>
            }
          >
            {initError}
          </Alert>
        ) : (
          <Stack spacing={2.25}>
            {status && !status.configured && (
              <Paper
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  bgcolor: alpha(
                    theme.palette.warning.main,
                    theme.palette.mode === 'dark' ? 0.08 : 0.05
                  ),
                  borderColor: alpha(theme.palette.warning.main, 0.35),
                }}
              >
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={1.25} alignItems="center">
                    <KeyOutlined color="warning" fontSize="small" />
                    <Typography variant="subtitle2" fontWeight={700}>
                      Connect Google Gemini to Activate AI Analysis
                    </Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                    For security, DebitTrack keeps all AI credentials on the backend server—no
                    secrets are bundled in the frontend. Add a Gemini API key in{' '}
                    <code>server/.env</code> and restart the backend to ask real questions about
                    your spending:
                  </Typography>
                  <Box
                    component="pre"
                    sx={{
                      m: 0,
                      p: 1.5,
                      borderRadius: 2,
                      fontSize: '0.78rem',
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      bgcolor: 'background.paper',
                      border: 1,
                      borderColor: 'divider',
                      overflowX: 'auto',
                    }}
                  >
                    {`GEMINI_API_KEY=your_google_ai_studio_key\nGEMINI_MODEL=gemini-2.5-flash`}
                  </Box>
                  <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap">
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={
                        refreshingStatus ? (
                          <CircularProgress size={14} color="inherit" />
                        ) : (
                          <RefreshOutlined fontSize="small" />
                        )
                      }
                      disabled={refreshingStatus}
                      onClick={() => void handleRefreshStatus()}
                    >
                      {refreshingStatus ? 'Checking...' : 'Check Server Config'}
                    </Button>
                  </Stack>
                </Stack>
              </Paper>
            )}

            {messages.length === 0 ? (
              <Stack spacing={2.5} sx={{ py: { xs: 1, sm: 2 } }}>
                <Box>
                  <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                    Ask anything about your outflows
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 620 }}>
                    Queries are analyzed against your real synced transactions for the selected
                    window ({days === 'all' ? 'All time' : `Last ${days} days`}). Choose a prompt
                    or type your own below.
                  </Typography>
                </Box>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 1.25,
                  }}
                >
                  {suggestedPrompts.map((promptText) => (
                    <Paper
                      key={promptText}
                      role="button"
                      tabIndex={status?.configured ? 0 : -1}
                      aria-disabled={!status?.configured}
                      onClick={() => {
                        if (status?.configured) {
                          void submitPrompt(promptText);
                        } else {
                          setInput(promptText);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (status?.configured) {
                            void submitPrompt(promptText);
                          } else {
                            setInput(promptText);
                          }
                        }
                      }}
                      sx={{
                        p: 1.75,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 1.25,
                        bgcolor: 'background.default',
                        '&:hover': {
                          borderColor: 'primary.main',
                          bgcolor: alpha(theme.palette.primary.main, 0.04),
                        },
                        '&:focus-visible': {
                          outline: '2px solid',
                          outlineColor: 'primary.main',
                          outlineOffset: 2,
                        },
                      }}
                    >
                      <SettingsSuggestOutlined
                        fontSize="small"
                        color="primary"
                        sx={{ mt: 0.15, flexShrink: 0 }}
                      />
                      <Typography variant="body2" sx={{ lineHeight: 1.5, fontWeight: 500 }}>
                        {promptText}
                      </Typography>
                    </Paper>
                  ))}
                </Box>
              </Stack>
            ) : (
              <Stack spacing={2}>
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  return (
                    <Stack
                      key={`${msg.role}-${idx}-${msg.createdAt}`}
                      alignItems={isUser ? 'flex-end' : 'flex-start'}
                    >
                      <Box
                        sx={{
                          maxWidth: { xs: '94%', sm: '82%' },
                          px: isUser ? 2 : 2.25,
                          py: isUser ? 1.25 : 1.75,
                          borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                          bgcolor: isUser
                            ? 'primary.main'
                            : theme.palette.mode === 'dark'
                              ? alpha(theme.palette.common.white, 0.04)
                              : '#F8FAFC',
                          color: isUser ? 'primary.contrastText' : 'text.primary',
                          border: isUser ? 'none' : `1px solid ${theme.palette.divider}`,
                          position: 'relative',
                        }}
                      >
                        {isUser ? (
                          <Typography variant="body2" sx={{ lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                            {msg.content}
                          </Typography>
                        ) : (
                          <Stack spacing={1}>
                            <FormattedAssistantText content={msg.content} />
                            <Stack direction="row" justifyContent="flex-end">
                              <Tooltip title={copiedIndex === idx ? 'Copied' : 'Copy answer'}>
                                <IconButton
                                  size="small"
                                  aria-label="Copy AI response"
                                  onClick={() => void handleCopyReply(idx, msg.content)}
                                  sx={{ opacity: 0.7, '&:hover': { opacity: 1 } }}
                                >
                                  {copiedIndex === idx ? (
                                    <CheckOutlined sx={{ fontSize: 15 }} color="success" />
                                  ) : (
                                    <ContentCopyOutlined sx={{ fontSize: 15 }} />
                                  )}
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          </Stack>
                        )}
                      </Box>
                    </Stack>
                  );
                })}

                {sending && (
                  <Stack alignItems="flex-start">
                    <Box
                      sx={{
                        px: 2.25,
                        py: 1.5,
                        borderRadius: '16px 16px 16px 4px',
                        border: 1,
                        borderColor: 'divider',
                        bgcolor: 'background.default',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                      }}
                    >
                      <CircularProgress size={16} />
                      <Typography variant="body2" color="text.secondary">
                        Analyzing your debits…
                      </Typography>
                    </Box>
                  </Stack>
                )}
              </Stack>
            )}

            {chatError && (
              <Alert
                severity="error"
                action={
                  failedPrompt ? (
                    <Button
                      color="inherit"
                      size="small"
                      disabled={sending}
                      onClick={() => void submitPrompt(failedPrompt)}
                    >
                      Retry
                    </Button>
                  ) : undefined
                }
              >
                {chatError}
              </Alert>
            )}

            <div ref={messagesEndRef} />
          </Stack>
        )}
      </Box>

      {/* Composer */}
      <Box
        component="form"
        onSubmit={handleFormSubmit}
        sx={{
          px: { xs: 1.5, sm: 3 },
          py: 1.75,
          borderTop: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Stack direction="row" spacing={1} alignItems="flex-end">
          <TextField
            inputRef={inputRef}
            fullWidth
            multiline
            maxRows={4}
            size="small"
            placeholder={
              status?.configured
                ? isMobile
                  ? 'Ask about your debits…'
                  : 'Ask a question about your spends, merchants, or banks… (Enter to send)'
                : 'Configure GEMINI_API_KEY in server/.env to enable AI insights…'
            }
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, MAX_PROMPT_CHARS))}
            disabled={loadingInit || sending || !status?.configured}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submitPrompt(input);
              }
            }}
            inputProps={{
              'aria-label': 'Ask DebitTrack AI a question',
            }}
          />
          <Tooltip title="Send question">
            <span>
              <IconButton
                type="submit"
                color="primary"
                disabled={loadingInit || sending || !status?.configured || !input.trim()}
                aria-label="Send question"
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: 2.5,
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  '&:hover': { bgcolor: 'primary.dark' },
                  '&.Mui-disabled': {
                    bgcolor: 'action.disabledBackground',
                    color: 'action.disabled',
                  },
                }}
              >
                {sending ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  <SendRounded fontSize="small" />
                )}
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
        {input.length > MAX_PROMPT_CHARS - 250 && (
          <Typography
            variant="caption"
            color={input.length >= MAX_PROMPT_CHARS ? 'error' : 'text.secondary'}
            sx={{ display: 'block', mt: 0.5, textAlign: 'right' }}
          >
            {input.length}/{MAX_PROMPT_CHARS}
          </Typography>
        )}
      </Box>
    </Paper>
  );
};
