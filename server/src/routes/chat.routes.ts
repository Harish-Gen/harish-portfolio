import { Router } from 'express';
import { z } from 'zod';
import { chatRateLimiter } from '../middleware/rateLimit.js';
import { streamPortfolioAnswer } from '../services/ai.service.js';

const chatBodySchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(1500, 'Message is too long'),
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

export const chatRouter = Router();

chatRouter.post('/chat', chatRateLimiter, async (req, res) => {
  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request', details: parsed.error.flatten() });
    return;
  }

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

  try {
    const result = await streamPortfolioAnswer({
      message: parsed.data.message,
      history: parsed.data.history,
      signal: abortController.signal,
      onToken: (delta) => {
        sendEvent('token', { delta });
      },
    });
    sendEvent('done', { content: result.content, sources: result.sources });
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
