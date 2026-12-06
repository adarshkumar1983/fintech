import dotenv from 'dotenv';
import path from 'path';

// Load from server/.env first, fallback to root .env if present
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function getEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const env = {
  PORT: Number(process.env.PORT ?? 5001),
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  CLIENT_URL: process.env.CLIENT_URL ?? 'http://localhost:5173',
  MONGODB_URI: process.env.MONGODB_URI ?? 'mongodb://localhost:27017/debittrack',
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET ?? '',
  GOOGLE_REDIRECT_URI:
    process.env.GOOGLE_REDIRECT_URI ?? 'http://localhost:5001/auth/google/callback',
  JWT_SECRET: process.env.JWT_SECRET ?? 'dev-insecure-jwt-secret-change-in-production',
  ENCRYPTION_KEY:
    process.env.ENCRYPTION_KEY ??
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
};

export function validateRuntimeEnv(): void {
  getEnv('GOOGLE_CLIENT_ID', env.GOOGLE_CLIENT_ID);
  getEnv('GOOGLE_CLIENT_SECRET', env.GOOGLE_CLIENT_SECRET);
  getEnv('GOOGLE_REDIRECT_URI', env.GOOGLE_REDIRECT_URI);
  getEnv('MONGODB_URI', env.MONGODB_URI);
  getEnv('JWT_SECRET', env.JWT_SECRET);
  getEnv('ENCRYPTION_KEY', env.ENCRYPTION_KEY);

  if (env.NODE_ENV === 'production') {
    if (env.JWT_SECRET === 'dev-insecure-jwt-secret-change-in-production' || env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be a strong non-default secret in production.');
    }
    if (env.ENCRYPTION_KEY === '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef') {
      throw new Error('ENCRYPTION_KEY must not use the development default in production.');
    }
  }

  const isHex32 = /^[0-9a-fA-F]{64}$/.test(env.ENCRYPTION_KEY);
  const isBase6432 = Buffer.from(env.ENCRYPTION_KEY, 'base64').length === 32;
  if (!isHex32 && !isBase6432) {
    throw new Error(
      'ENCRYPTION_KEY must be a 64-character hex string or a base64-encoded 32-byte key for aes-256-gcm.'
    );
  }
}
