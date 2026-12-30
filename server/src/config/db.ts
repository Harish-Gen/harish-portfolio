import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

let pool: pg.Pool | null = null;

/**
 * Lazily creates the PostgreSQL connection pool.
 * Uses SSL (rejectUnauthorized: false) for hosted providers like Supabase / Neon.
 */
export function getPool(): pg.Pool | null {
  if (!env.DATABASE_URL) return null;
  if (!pool) {
    const isLocal =
      env.DATABASE_URL.includes('localhost') || env.DATABASE_URL.includes('127.0.0.1');
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 8,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
    pool.on('error', (err) => {
      console.error('[DB] Unexpected pool error:', err.message);
    });
  }
  return pool;
}

export async function checkDbHealth(): Promise<boolean> {
  const db = getPool();
  if (!db) return false;
  try {
    await db.query('SELECT 1');
    return true;
  } catch (err) {
    console.error('[DB] Health check failed:', err instanceof Error ? err.message : err);
    return false;
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
