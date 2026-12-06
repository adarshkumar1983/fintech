import { alpha, createTheme } from '@mui/material/styles';

export type ThemeMode = 'light' | 'dark';

export function createAppTheme(mode: ThemeMode) {
  const isDark = mode === 'dark';

  return createTheme({
    palette: {
      mode,
      primary: isDark
        ? {
            main: '#60A5FA',
            dark: '#3B82F6',
            light: '#93C5FD',
            contrastText: '#0B1120',
          }
        : {
            main: '#0F4C81',
            dark: '#0A355C',
            light: '#3B75A8',
            contrastText: '#FFFFFF',
          },
      secondary: isDark
        ? {
            main: '#2DD4BF',
          }
        : {
            main: '#0D9488',
          },
      error: isDark
        ? {
            main: '#F87171',
          }
        : {
            main: '#DC2626',
          },
      info: isDark
        ? {
            main: '#38BDF8',
          }
        : {
            main: '#0284C7',
          },
      background: isDark
        ? {
            default: '#0B1120',
            paper: '#111827',
          }
        : {
            default: '#F4F7FA',
            paper: '#FFFFFF',
          },
      text: isDark
        ? {
            primary: '#F1F5F9',
            secondary: '#94A3B8',
          }
        : {
            primary: '#0F172A',
            secondary: '#475569',
          },
      divider: isDark ? 'rgba(148, 163, 184, 0.16)' : '#E2E8F0',
    },
    typography: {
      fontFamily:
        '"Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif',
      h4: {
        fontWeight: 700,
        letterSpacing: '-0.025em',
      },
      h5: {
        fontWeight: 700,
        letterSpacing: '-0.02em',
      },
      h6: {
        fontWeight: 600,
        letterSpacing: '-0.015em',
      },
      subtitle1: {
        letterSpacing: '-0.01em',
      },
    },
    shape: {
      borderRadius: 14,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            colorScheme: mode,
            overflowX: 'hidden',
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
          },
          code: {
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: '0.85em',
            padding: '2px 5px',
            borderRadius: 4,
            backgroundColor: isDark
              ? 'rgba(148, 163, 184, 0.16)'
              : 'rgba(15, 23, 42, 0.06)',
          },
        },
      },
      MuiPaper: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: ({ theme }) => ({
            backgroundImage: 'none',
            border: `1px solid ${theme.palette.divider}`,
            boxShadow: isDark
              ? 'none'
              : '0 1px 2px rgba(15, 23, 42, 0.03), 0 4px 16px rgba(15, 23, 42, 0.02)',
            transition: 'border-color 0.2s cubic-bezier(0.2, 0, 0, 1), box-shadow 0.2s cubic-bezier(0.2, 0, 0, 1)',
          }),
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: {
            backdropFilter: 'blur(6px)',
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderBottomColor: theme.palette.divider,
          }),
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: ({ theme }) => ({
            borderRadius: 10,
            backgroundColor: isDark ? alpha(theme.palette.common.white, 0.02) : undefined,
          }),
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 600,
            borderRadius: 10,
            transition: 'transform 0.15s ease, background-color 0.15s ease, border-color 0.15s ease',
          },
        },
      },
    },
  });
}
