import crypto from 'crypto';
import { Request, Response, Router } from 'express';
import { google } from 'googleapis';
import { env } from '../config/env';
import {
  AuthenticatedRequest,
  requireAuth,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from '../middleware/auth';
import { User } from '../models/User';
import { encryptToken } from '../utils/crypto';

const router = Router();

const OAUTH_STATE_COOKIE = 'debittrack_oauth_state';
const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

export function createOAuth2Client() {
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI
  );
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    const primary = forwardedProto.split(',')[0]?.trim().toLowerCase();
    if (primary === 'https') return true;
  }
  return Boolean(req.secure || req.protocol === 'https');
}

function getCookieOptions(req: Request, maxAgeMs?: number) {
  return {
    httpOnly: true,
    secure: isHttpsRequest(req),
    sameSite: 'lax' as const,
    ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {}),
    path: '/',
  };
}

function hasPlaceholderOAuthConfig(): boolean {
  return (
    !env.GOOGLE_CLIENT_ID ||
    !env.GOOGLE_CLIENT_SECRET ||
    env.GOOGLE_CLIENT_ID.startsWith('your-') ||
    env.GOOGLE_CLIENT_SECRET.startsWith('your-')
  );
}

/**
 * GET /auth/google
 * Initiates Google OAuth 2.0 consent flow requesting offline access & gmail.readonly.
 */
router.get('/google', (req: Request, res: Response) => {
  if (hasPlaceholderOAuthConfig()) {
    res.redirect(`${env.CLIENT_URL}/login?error=oauth_not_configured`);
    return;
  }

  const oauth2Client = createOAuth2Client();
  const state = crypto.randomBytes(24).toString('hex');

  res.cookie(OAUTH_STATE_COOKIE, state, getCookieOptions(req, 10 * 60 * 1000));

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: GMAIL_SCOPES,
    state,
    include_granted_scopes: true,
  });

  res.redirect(authUrl);
});

/**
 * GET /auth/google/callback
 * Exchanges OAuth code for tokens, encrypts and stores them in MongoDB, and sets a JWT cookie.
 */
router.get('/google/callback', async (req: Request, res: Response) => {
  const { code, state, error } = req.query as {
    code?: string;
    state?: string;
    error?: string;
  };

  if (error) {
    res.redirect(`${env.CLIENT_URL}/login?error=${encodeURIComponent(error)}`);
    return;
  }

  const expectedState = req.cookies?.[OAUTH_STATE_COOKIE] as string | undefined;
  res.clearCookie(OAUTH_STATE_COOKIE, getCookieOptions(req));

  if (!code || !state || !expectedState || state !== expectedState) {
    res.redirect(`${env.CLIENT_URL}/login?error=invalid_oauth_state`);
    return;
  }

  try {
    const oauth2Client = createOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);

    if (!tokens.access_token) {
      res.redirect(`${env.CLIENT_URL}/login?error=missing_access_token`);
      return;
    }

    const grantedScopes = (tokens.scope ?? '').split(/\s+/);
    if (tokens.scope && !grantedScopes.includes('https://www.googleapis.com/auth/gmail.readonly')) {
      res.redirect(`${env.CLIENT_URL}/login?error=missing_gmail_scope`);
      return;
    }

    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data: profile } = await oauth2.userinfo.get();

    if (!profile.id || !profile.email) {
      res.redirect(`${env.CLIENT_URL}/login?error=missing_profile_info`);
      return;
    }

    const encryptedAccessToken = encryptToken(tokens.access_token);
    const updateData: Record<string, unknown> = {
      googleId: profile.id,
      email: profile.email.toLowerCase(),
      name: profile.name ?? profile.email.split('@')[0] ?? 'User',
      picture: profile.picture ?? undefined,
      accessToken: encryptedAccessToken,
      tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : undefined,
      needsReauth: false,
    };

    if (tokens.refresh_token) {
      updateData.refreshToken = encryptToken(tokens.refresh_token);
    }

    const user = await User.findOneAndUpdate(
      { googleId: profile.id },
      { $set: updateData },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const jwtToken = signSessionToken({
      userId: String(user._id),
      email: user.email,
    });

    res.cookie(SESSION_COOKIE_NAME, jwtToken, getCookieOptions(req, 7 * 24 * 60 * 60 * 1000));
    res.redirect(`${env.CLIENT_URL}/dashboard`);
  } catch (err) {
    console.error('[Auth] OAuth callback failed:', err);
    res.redirect(`${env.CLIENT_URL}/login?error=oauth_exchange_failed`);
  }
});

/**
 * GET /auth/me
 * Returns the authenticated user's safe profile details.
 */
router.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await User.findById(req.userId).select(
      'googleId email name picture needsReauth lastSyncedAt createdAt'
    );

    if (!user) {
      res.status(404).json({ error: 'USER_NOT_FOUND', message: 'User not found.' });
      return;
    }

    res.json({
      user: {
        id: String(user._id),
        googleId: user.googleId,
        email: user.email,
        name: user.name,
        picture: user.picture,
        needsReauth: user.needsReauth,
        lastSyncedAt: user.lastSyncedAt,
      },
    });
  } catch (err) {
    console.error('[Auth] /me error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to load profile.' });
  }
});

/**
 * POST /auth/logout
 * Clears the session cookie.
 */
router.post('/logout', (req: Request, res: Response) => {
  res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions(req));
  res.json({ success: true });
});

export default router;
