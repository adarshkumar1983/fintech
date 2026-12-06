import { Response, Router } from 'express';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { AiConversation } from '../models/AiConversation';
import {
  AiContextWindow,
  AiServiceError,
  generateFinancialInsight,
  getAiConfigurationStatus,
} from '../services/aiService';

const router = Router();
const VALID_DAYS = new Set<AiContextWindow>(['7', '30', '90', 'all']);
const MAX_STORED_MESSAGES = 40;
const MAX_PROMPT_LENGTH = 1500;

router.use(requireAuth);

/**
 * GET /api/ai/status
 * Reports whether the server-side Gemini integration is configured (never exposes API keys).
 */
router.get('/status', (_req: AuthenticatedRequest, res: Response) => {
  res.json(getAiConfigurationStatus());
});

/**
 * GET /api/ai/history
 * Returns the signed-in user's saved AI conversation history.
 */
router.get('/history', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const conversation = await AiConversation.findOne({ userId: req.userId }).lean();
    res.json({
      messages: conversation?.messages ?? [],
      updatedAt: conversation?.updatedAt ?? null,
    });
  } catch (err) {
    console.error('[AI] Failed loading history:', err);
    res.status(500).json({
      error: 'AI_HISTORY_FAILED',
      message: 'Failed to load AI conversation history.',
    });
  }
});

/**
 * POST /api/ai/chat
 * Answers a spending question using real Gemini AI grounded in the user's MongoDB debits.
 */
router.post('/chat', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const body = (req.body ?? {}) as { message?: unknown; days?: unknown };
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const rawDays = typeof body.days === 'string' ? body.days : '30';
    const days: AiContextWindow = VALID_DAYS.has(rawDays as AiContextWindow)
      ? (rawDays as AiContextWindow)
      : '30';

    if (!message) {
      res.status(400).json({
        error: 'MISSING_PROMPT',
        message: 'Please enter a question about your debits.',
      });
      return;
    }

    if (message.length > MAX_PROMPT_LENGTH) {
      res.status(400).json({
        error: 'PROMPT_TOO_LONG',
        message: `Please keep your question under ${MAX_PROMPT_LENGTH} characters.`,
      });
      return;
    }

    const existing = await AiConversation.findOne({ userId: req.userId }).lean();
    const { reply, context } = await generateFinancialInsight({
      userId: req.userId,
      message,
      days,
      history: existing?.messages ?? [],
    });

    const now = new Date();
    const updated = await AiConversation.findOneAndUpdate(
      { userId: req.userId },
      {
        $push: {
          messages: {
            $each: [
              { role: 'user', content: message, createdAt: now },
              { role: 'assistant', content: reply, createdAt: new Date() },
            ],
            $slice: -MAX_STORED_MESSAGES,
          },
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    res.json({
      reply,
      messages: updated?.messages ?? [],
      contextSummary: {
        transactionCount: context.transactionCount,
        totalSpent: context.totalSpent,
        periodLabel: context.periodLabel,
      },
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.statusCode).json({
        error: err.code,
        message: err.message,
      });
      return;
    }

    console.error('[AI] Chat error:', err);
    res.status(500).json({
      error: 'AI_CHAT_FAILED',
      message: 'Failed to generate AI spending insight.',
    });
  }
});

/**
 * DELETE /api/ai/history
 * Clears the signed-in user's saved AI conversation thread.
 */
router.delete('/history', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.userId) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    await AiConversation.findOneAndUpdate(
      { userId: req.userId },
      { $set: { messages: [] } }
    );
    res.json({ success: true });
  } catch (err) {
    console.error('[AI] Clear history error:', err);
    res.status(500).json({
      error: 'AI_CLEAR_FAILED',
      message: 'Failed to clear conversation history.',
    });
  }
});

export default router;
