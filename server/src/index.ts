import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { env } from './config/env.js';
import { checkDbHealth } from './config/db.js';
import { getActiveStorageProvider } from './config/storage.js';
import { isAdminAuthConfigured } from './middleware/auth.js';
import { chatRouter } from './routes/chat.routes.js';
import { adminRouter } from './routes/admin.routes.js';

const app = express();

// Required on Render/proxies so express-rate-limit & secure cookies work accurately
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: env.FRONTEND_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  })
);
app.use(cookieParser());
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
    adminAuthConfigured: isAdminAuthConfigured(),
    storageProvider: getActiveStorageProvider(),
    model: env.GEMINI_CHAT_MODEL,
    embeddingModel: env.GEMINI_EMBEDDING_MODEL,
    database: dbStatus,
  });
});

app.use('/api', chatRouter);
app.use('/api/admin', adminRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: `File exceeds ${env.MAX_UPLOAD_MB} MB limit.` });
      return;
    }
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof Error && err.message.includes('Only .pdf and .docx')) {
    res.status(400).json({ error: err.message });
    return;
  }
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(env.PORT, () => {
  console.log(`Portfolio AI server listening on http://localhost:${env.PORT}`);
});
