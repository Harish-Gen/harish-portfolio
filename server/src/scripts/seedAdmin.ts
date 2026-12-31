import bcrypt from 'bcryptjs';
import { closePool, getPool } from '../config/db.js';
import { env } from '../config/env.js';

/**
 * CLI to create or reset an admin account in PostgreSQL.
 * Usage:
 *   npm --prefix server run seed:admin -- you@example.com "YourStrongPassword!"
 * Or via env vars ADMIN_EMAIL and ADMIN_PASSWORD.
 */
async function main() {
  const db = getPool();
  if (!db) {
    throw new Error('DATABASE_URL is not configured in server/.env.');
  }

  const email = (process.argv[2] || env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.argv[3] || process.env.ADMIN_PASSWORD || '';

  if (!email || !email.includes('@')) {
    throw new Error('Provide a valid admin email as argument 1 or ADMIN_EMAIL.');
  }
  if (password.length < 10) {
    throw new Error('Admin password must be at least 10 characters long.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const { rows } = await db.query<{ id: string; email: string }>(
    `INSERT INTO admin_users (email, password_hash, role)
     VALUES ($1, $2, 'admin')
     ON CONFLICT (email)
     DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'admin'
     RETURNING id, email`,
    [email, passwordHash]
  );

  console.log('Admin account ready:', rows[0]);
}

main()
  .catch((err) => {
    console.error('Seed admin failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
