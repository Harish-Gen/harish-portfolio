import { Router } from 'express';
import { z } from 'zod';
import { chatRateLimiter, sessionRateLimiter } from '../middleware/rateLimit.js';
import { streamPortfolioAnswer } from '../services/ai.service.js';
import {
  appendMessage,
  deleteSession,
  ensureSession,
  getRecentTurns,
  getSessionById,
  getSessionMessages,
  listSessions,
} from '../services/session.service.js';

const chatBodySchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(1500, 'Message is too long'),
  sessionId: z.string().uuid().optional().nullable(),
  visitorId: z.string().trim().min(4).max(120).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

function getVisitorId(req: { headers: Record<string, unknown>; body?: { visitorId?: string } }): string {
  const headerVal = req.headers['x-visitor-id'];
  const raw = typeof headerVal === 'string' ? headerVal.trim() : req.body?.visitorId?.trim();
  if (raw && raw.length >= 4 && raw.length <= 120) {
    return raw;
  }
  return '';
}

export const chatRouter = Router();

chatRouter.post('/chat', chatRateLimiter, async (req, res) => {
  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request', details: parsed.error.flatten() });
    return;
  }

  const visitorId = getVisitorId(req);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const abortController = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  let activeSessionId: string | null = null;
  let verifiedHistory = parsed.data.history;
  if (visitorId) {
    try {
      activeSessionId = await ensureSession({
        sessionId: parsed.data.sessionId,
        visitorId,
        firstMessage: parsed.data.message,
      });
      if (activeSessionId) {
        // Prefer server-stored history over client-supplied turns to prevent role spoofing
        const dbTurns = await getRecentTurns(activeSessionId, visitorId, 8);
        if (dbTurns.length > 0) {
          verifiedHistory = dbTurns;
        }
        await appendMessage({
          sessionId: activeSessionId,
          role: 'user',
          content: parsed.data.message,
        });
      }
    } catch (dbErr) {
      console.warn('[POST /api/chat] Session persistence skipped:', dbErr instanceof Error ? dbErr.message : dbErr);
    }
  }

  try {
    const result = await streamPortfolioAnswer({
      message: parsed.data.message,
      history: verifiedHistory,
      signal: abortController.signal,
      onToken: (delta) => {
        sendEvent('token', { delta });
      },
    });

    if (activeSessionId && result.content) {
      try {
        await appendMessage({
          sessionId: activeSessionId,
          role: 'assistant',
          content: result.content,
          sources: result.sources,
        });
      } catch (dbErr) {
        console.warn('[POST /api/chat] Assistant message save skipped:', dbErr instanceof Error ? dbErr.message : dbErr);
      }
    }

    sendEvent('done', {
      sessionId: activeSessionId,
      content: result.content,
      sources: result.sources,
      retrievedCount: result.retrievedCount,
    });
  } catch (err) {
    if (!abortController.signal.aborted) {
      console.error('[POST /api/chat] Error:', err);
      const status = (err as { status?: number })?.status;
      const code = (err as { code?: string })?.code;
      let message = 'Failed to generate response. Please try again.';
      if (err instanceof Error && err.message.includes('GEMINI_API_KEY')) {
        message = 'Gemini API key is not configured on the server.';
      } else if (status === 401 || status === 400 || code === 'invalid_api_key') {
        message = `Invalid Gemini API request/key (${status ?? '400'}). Check server/.env.`;
      } else if (code === 'insufficient_quota' || status === 429) {
        message = 'Gemini rate limit/quota reached (429). Wait a moment and retry.';
      } else if (status === 404 || code === 'model_not_found') {
        message = 'Configured Gemini model was not found (404).';
      }
      sendEvent('error', { error: message });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

chatRouter.get('/chat/sessions', sessionRateLimiter, async (req, res) => {
  const visitorId = getVisitorId(req);
  if (!visitorId) {
    res.status(400).json({ error: 'x-visitor-id header is required' });
    return;
  }
  const sessions = await listSessions(visitorId);
  res.json({ sessions });
});

chatRouter.get('/chat/sessions/:id', sessionRateLimiter, async (req, res) => {
  const visitorId = getVisitorId(req);
  if (!visitorId) {
    res.status(400).json({ error: 'x-visitor-id header is required' });
    return;
  }
  const session = await getSessionById(String(req.params.id), visitorId);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  res.json({ session });
});

chatRouter.get('/chat/sessions/:id/messages', sessionRateLimiter, async (req, res) => {
  const visitorId = getVisitorId(req);
  if (!visitorId) {
    res.status(400).json({ error: 'x-visitor-id header is required' });
    return;
  }
  const messages = await getSessionMessages(String(req.params.id), visitorId);
  if (!messages) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  res.json({ messages });
});

chatRouter.delete('/chat/sessions/:id', sessionRateLimiter, async (req, res) => {
  const visitorId = getVisitorId(req);
  if (!visitorId) {
    res.status(400).json({ error: 'x-visitor-id header is required' });
    return;
  }
  const deleted = await deleteSession(String(req.params.id), visitorId);
  if (!deleted) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  res.json({ deleted: true });
});
