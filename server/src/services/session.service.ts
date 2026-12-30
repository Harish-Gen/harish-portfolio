import { getPool } from '../config/db.js';
import type { SourceRef } from './ai.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export async function ensureSession(params: {
  sessionId?: string | null;
  visitorId: string;
  firstMessage: string;
}): Promise<string | null> {
  const db = getPool();
  if (!db) return null;

  if (isValidUuid(params.sessionId)) {
    const existing = await db.query<{ id: string }>(
      'SELECT id FROM chat_sessions WHERE id = $1 AND visitor_id = $2',
      [params.sessionId, params.visitorId]
    );
    if (existing.rowCount && existing.rows[0]) {
      return existing.rows[0].id;
    }
  }

  const title = params.firstMessage.slice(0, 64).trim() || 'New conversation';
  const created = await db.query<{ id: string }>(
    'INSERT INTO chat_sessions (title, visitor_id) VALUES ($1, $2) RETURNING id',
    [title, params.visitorId]
  );
  return created.rows[0].id;
}

export async function appendMessage(params: {
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: SourceRef[];
}): Promise<void> {
  const db = getPool();
  if (!db) return;

  await db.query(
    `INSERT INTO chat_messages (session_id, role, content, sources)
     VALUES ($1, $2, $3, $4::jsonb)`,
    [params.sessionId, params.role, params.content, JSON.stringify(params.sources ?? [])]
  );
  await db.query('UPDATE chat_sessions SET updated_at = now() WHERE id = $1', [params.sessionId]);
}

export async function listSessions(visitorId: string) {
  const db = getPool();
  if (!db) return [];
  const { rows } = await db.query(
    `SELECT id, title, created_at, updated_at
     FROM chat_sessions
     WHERE visitor_id = $1
     ORDER BY updated_at DESC
     LIMIT 20`,
    [visitorId]
  );
  return rows;
}

export async function getSessionById(sessionId: string, visitorId: string) {
  const db = getPool();
  if (!db || !isValidUuid(sessionId)) return null;
  const { rows } = await db.query(
    `SELECT id, title, created_at, updated_at
     FROM chat_sessions
     WHERE id = $1 AND visitor_id = $2`,
    [sessionId, visitorId]
  );
  return rows[0] ?? null;
}

export async function getSessionMessages(sessionId: string, visitorId: string) {
  const db = getPool();
  if (!db || !isValidUuid(sessionId)) return null;
  const session = await getSessionById(sessionId, visitorId);
  if (!session) return null;

  const { rows } = await db.query(
    `SELECT id, role, content, sources, created_at
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at ASC`,
    [sessionId]
  );
  return rows;
}

/**
 * Fetches the last N verified turns from the database for a visitor's session
 * so clients cannot spoof fake assistant messages in request payloads.
 */
export async function getRecentTurns(
  sessionId: string,
  visitorId: string,
  limit = 8
): Promise<Array<{ role: 'user' | 'assistant'; content: string }>> {
  const db = getPool();
  if (!db || !isValidUuid(sessionId)) return [];
  const session = await getSessionById(sessionId, visitorId);
  if (!session) return [];

  const { rows } = await db.query<{ role: 'user' | 'assistant'; content: string }>(
    `SELECT role, content
     FROM (
       SELECT role, content, created_at
       FROM chat_messages
       WHERE session_id = $1 AND role IN ('user', 'assistant')
       ORDER BY created_at DESC
       LIMIT $2
     ) recent
     ORDER BY created_at ASC`,
    [sessionId, limit]
  );
  return rows;
}

export async function deleteSession(sessionId: string, visitorId: string): Promise<boolean> {
  const db = getPool();
  if (!db || !isValidUuid(sessionId)) return false;
  const result = await db.query(
    'DELETE FROM chat_sessions WHERE id = $1 AND visitor_id = $2',
    [sessionId, visitorId]
  );
  return Boolean(result.rowCount && result.rowCount > 0);
}
