import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { connectDB } from './config/db';
import { env, validateRuntimeEnv } from './config/env';
import authRoutes from './routes/authRoutes';
import aiRoutes from './routes/aiRoutes';
import transactionRoutes from './routes/transactionRoutes';
import { startGmailAutoSyncScheduler } from './services/gmailSyncService';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          // Allow serving built client over plain HTTP LAN IPs (e.g. iPhone Safari on Wi-Fi)
          'upgrade-insecure-requests': null,
          'img-src': [
            "'self'",
            'data:',
            'https://lh3.googleusercontent.com',
            'https://*.googleusercontent.com',
          ],
        },
      },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    })
  );
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(express.text({ type: 'text/*' }));
  app.use(cookieParser());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'debittrack-server' });
  });

  app.use('/auth', authRoutes);
  app.use('/api/transactions', transactionRoutes);
  app.use('/api/ai', aiRoutes);

  // Serve built React frontend on port 5001 when available (fixes GET / 404 over ngrok)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(path.join(clientDistPath, 'index.html'))) {
    app.use(express.static(clientDistPath));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/auth/')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Server] Unhandled error:', err);
    res.status(500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred.',
    });
  });

  return app;
}

async function startServer(): Promise<void> {
  validateRuntimeEnv();
  await connectDB();

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[Server] DebitTrack API running on http://localhost:${env.PORT}`);
    startGmailAutoSyncScheduler();
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Server] Fatal startup error:', err);
    process.exit(1);
  });
}
