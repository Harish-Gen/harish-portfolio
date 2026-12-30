import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { checkDbHealth } from './config/db.js';
import { chatRouter } from './routes/chat.routes.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: env.FRONTEND_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '64kb' }));

app.get('/api/health', async (_req, res) => {
  const dbStatus = !env.DATABASE_URL
    ? 'not_configured'
    : (await checkDbHealth())
      ? 'connected'
      : 'error';
  res.json({
    status: 'ok',
    service: 'harish-portfolio-api',
    provider: 'gemini',
    aiConfigured: Boolean(env.GEMINI_API_KEY),
    model: env.GEMINI_CHAT_MODEL,
    embeddingModel: env.GEMINI_EMBEDDING_MODEL,
    database: dbStatus,
  });
});

app.use('/api', chatRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(env.PORT, () => {
  console.log(`Portfolio AI server listening on http://localhost:${env.PORT}`);
});
