import { Router } from 'express';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { z } from 'zod';
import { getPool } from '../config/db.js';
import {
  deletePrivateFile,
  getActiveStorageProvider,
  readPrivateFile,
  savePrivateFile,
} from '../config/storage.js';
import {
  ADMIN_COOKIE_NAME,
  getAdminCookieOptions,
  isAdminAuthConfigured,
  requireAdmin,
  signAdminToken,
} from '../middleware/auth.js';
import { adminApiRateLimiter, adminLoginRateLimiter } from '../middleware/rateLimit.js';
import { documentUpload, validateDocumentBytes } from '../middleware/upload.js';
import { ingestDocumentBuffer } from '../services/ingestion.service.js';
import { isValidUuid } from '../services/session.service.js';

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

function deriveTitle(rawTitle: unknown, originalName: string): string {
  if (typeof rawTitle === 'string' && rawTitle.trim().length > 0) {
    return rawTitle.trim().slice(0, 140);
  }
  const base = path.basename(originalName, path.extname(originalName));
  return base.replace(/[_-]+/g, ' ').trim().slice(0, 140) || 'Uploaded Document';
}

export const adminRouter = Router();

// --- Public Auth Endpoints ---

adminRouter.post('/login', adminLoginRateLimiter, async (req, res) => {
  if (!isAdminAuthConfigured()) {
    res.status(503).json({
      error: 'Admin auth is not configured. Set JWT_SECRET (16+ chars) on the server.',
    });
    return;
  }

  const db = getPool();
  if (!db) {
    res.status(503).json({ error: 'Database is not configured on the server.' });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email and password.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const { rows } = await db.query<{
    id: string;
    email: string;
    password_hash: string;
    role: string;
  }>('SELECT id, email, password_hash, role FROM admin_users WHERE email = $1 LIMIT 1', [email]);

  const user = rows[0];
  const valid = user ? await bcrypt.compare(parsed.data.password, user.password_hash) : false;

  if (!user || !valid || user.role !== 'admin') {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  await db.query('UPDATE admin_users SET last_login_at = now() WHERE id = $1', [user.id]);

  const token = signAdminToken({ id: user.id, email: user.email, role: 'admin' });
  res.cookie(ADMIN_COOKIE_NAME, token, getAdminCookieOptions());
  res.json({
    admin: {
      id: user.id,
      email: user.email,
      role: 'admin',
    },
  });
});

adminRouter.post('/logout', (_req, res) => {
  const opts = getAdminCookieOptions();
  res.clearCookie(ADMIN_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path,
  });
  res.json({ ok: true });
});

// --- Protected Admin Endpoints ---

adminRouter.use(requireAdmin, adminApiRateLimiter);

adminRouter.get('/me', (req, res) => {
  res.json({
    admin: req.adminUser,
    storageProvider: getActiveStorageProvider(),
  });
});

adminRouter.get('/documents', async (_req, res) => {
  const db = getPool();
  if (!db) {
    res.status(503).json({ error: 'Database is not configured.' });
    return;
  }

  const { rows } = await db.query(
    `SELECT
       id,
       source_type,
       title,
       original_name,
       mime_type,
       file_size_bytes,
       version,
       is_active,
       is_latest_resume,
       status,
       error_message,
       chunk_count,
       created_at,
       updated_at
     FROM knowledge_sources
     ORDER BY is_latest_resume DESC, updated_at DESC`
  );

  res.json({
    documents: rows,
    storageProvider: getActiveStorageProvider(),
  });
});

adminRouter.post('/documents', documentUpload.single('file'), async (req, res) => {
  const db = getPool();
  if (!db) {
    res.status(503).json({ error: 'Database is not configured.' });
    return;
  }
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Please attach a PDF or DOCX file.' });
    return;
  }

  let validated;
  try {
    validated = await validateDocumentBytes(file);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid document file.' });
    return;
  }

  const isLatestResume =
    String(req.body?.isLatestResume || '').toLowerCase() === 'true' &&
    validated.sourceType === 'pdf';
  const sourceType = isLatestResume ? 'resume' : validated.sourceType;
  const title = deriveTitle(req.body?.title, file.originalname);

  let storageKey: string;
  try {
    storageKey = await savePrivateFile({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: validated.mimeType,
    });
  } catch (err) {
    console.error('[Admin Upload] Storage save failed:', err);
    res.status(500).json({ error: 'Failed to save file to private storage.' });
    return;
  }

  try {
    const result = await ingestDocumentBuffer({
      sourceType,
      title,
      originalName: file.originalname,
      buffer: file.buffer,
      mimeType: validated.mimeType,
      storageKey,
      isLatestResume,
      uploadedBy: req.adminUser?.id ?? null,
    });
    res.status(201).json({ document: result });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Document processing failed.';
    // Store failed record so admin can inspect error_message and retry/delete
    const { rows } = await db.query(
      `INSERT INTO knowledge_sources (
         source_type, title, original_name, storage_key, mime_type,
         file_size_bytes, version, is_active, is_latest_resume, status,
         error_message, chunk_count, uploaded_by
       ) VALUES ($1,$2,$3,$4,$5,$6,1,false,false,'failed',$7,0,$8)
       RETURNING id, title, status, error_message`,
      [
        sourceType,
        title,
        file.originalname,
        storageKey,
        validated.mimeType,
        file.buffer.length,
        errMsg,
        req.adminUser?.id ?? null,
      ]
    );
    res.status(422).json({ error: errMsg, document: rows[0] });
  }
});

adminRouter.put('/documents/:id', documentUpload.single('file'), async (req, res) => {
  const db = getPool();
  if (!db) {
    res.status(503).json({ error: 'Database is not configured.' });
    return;
  }
  const id = String(req.params.id);
  if (!isValidUuid(id)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Please attach a replacement PDF or DOCX file.' });
    return;
  }

  const existingRes = await db.query<{
    id: string;
    title: string;
    storage_key: string | null;
    is_latest_resume: boolean;
  }>('SELECT id, title, storage_key, is_latest_resume FROM knowledge_sources WHERE id = $1', [id]);

  const existing = existingRes.rows[0];
  if (!existing) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  let validated;
  try {
    validated = await validateDocumentBytes(file);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid document file.' });
    return;
  }

  const sourceType = existing.is_latest_resume ? 'resume' : validated.sourceType;
  const title = deriveTitle(req.body?.title || existing.title, file.originalname);

  let newStorageKey: string;
  try {
    newStorageKey = await savePrivateFile({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: validated.mimeType,
    });
  } catch (err) {
    console.error('[Admin Replace] Storage save failed:', err);
    res.status(500).json({ error: 'Failed to store replacement file.' });
    return;
  }

  try {
    const result = await ingestDocumentBuffer({
      sourceType,
      title,
      originalName: file.originalname,
      buffer: file.buffer,
      mimeType: validated.mimeType,
      storageKey: newStorageKey,
      replaceSourceId: existing.id,
      isLatestResume: existing.is_latest_resume,
      uploadedBy: req.adminUser?.id ?? null,
    });
    // Only delete old private file after new version commits cleanly
    if (existing.storage_key && existing.storage_key !== newStorageKey) {
      await deletePrivateFile(existing.storage_key);
    }
    res.json({ document: result });
  } catch (err) {
    await deletePrivateFile(newStorageKey);
    const errMsg = err instanceof Error ? err.message : 'Replacement processing failed.';
    res.status(422).json({ error: errMsg });
  }
});

adminRouter.post('/documents/:id/reprocess', async (req, res) => {
  const db = getPool();
  if (!db) {
    res.status(503).json({ error: 'Database is not configured.' });
    return;
  }
  const id = String(req.params.id);
  if (!isValidUuid(id)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  const existingRes = await db.query<{
    id: string;
    source_type: 'resume' | 'pdf' | 'docx';
    title: string;
    original_name: string | null;
    storage_key: string | null;
    mime_type: string | null;
    is_latest_resume: boolean;
  }>(
    `SELECT id, source_type, title, original_name, storage_key, mime_type, is_latest_resume
     FROM knowledge_sources WHERE id = $1`,
    [id]
  );

  const doc = existingRes.rows[0];
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  if (!doc.storage_key) {
    res.status(400).json({ error: 'Source file is unavailable for reprocessing.' });
    return;
  }

  try {
    const buffer = await readPrivateFile(doc.storage_key);
    const result = await ingestDocumentBuffer({
      sourceType: doc.source_type,
      title: doc.title,
      originalName: doc.original_name || `${doc.title}.${doc.source_type === 'docx' ? 'docx' : 'pdf'}`,
      buffer,
      mimeType:
        doc.mime_type ||
        (doc.source_type === 'docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'application/pdf'),
      storageKey: doc.storage_key,
      replaceSourceId: doc.id,
      isLatestResume: doc.is_latest_resume,
      uploadedBy: req.adminUser?.id ?? null,
    });
    res.json({ document: result });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Reprocessing failed.';
    await db.query(
      `UPDATE knowledge_sources SET status = 'failed', error_message = $2, updated_at = now() WHERE id = $1`,
      [doc.id, errMsg]
    );
    res.status(422).json({ error: errMsg });
  }
});

adminRouter.delete('/documents/:id', async (req, res) => {
  const db = getPool();
  if (!db) {
    res.status(503).json({ error: 'Database is not configured.' });
    return;
  }
  const id = String(req.params.id);
  if (!isValidUuid(id)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  const deletedRes = await db.query<{ id: string; storage_key: string | null }>(
    'DELETE FROM knowledge_sources WHERE id = $1 RETURNING id, storage_key',
    [id]
  );

  const deleted = deletedRes.rows[0];
  if (!deleted) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  await deletePrivateFile(deleted.storage_key);
  res.json({ deleted: true, id: deleted.id });
});
