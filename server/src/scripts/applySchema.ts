import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { closePool, getPool } from '../config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(__dirname, '../../db/schema.sql');

async function main() {
  const db = getPool();
  if (!db) {
    throw new Error('DATABASE_URL is not set in server/.env');
  }

  const sql = readFileSync(schemaPath, 'utf-8');
  console.log('Applying database schema from server/db/schema.sql...');
  await db.query(sql);
  console.log('Schema applied successfully.');
}

main()
  .catch((err) => {
    console.error('Schema migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
