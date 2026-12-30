import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { closePool, getPool } from '../config/db.js';
import { ingestDocumentBuffer } from '../services/ingestion.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultResumePath = path.resolve(__dirname, '../../../public/harish-kumar-cv.pdf');

async function main() {
  const db = getPool();
  if (!db) {
    throw new Error('DATABASE_URL is not set in server/.env');
  }

  const filePath = process.argv[2] ? path.resolve(process.argv[2]) : defaultResumePath;
  if (!existsSync(filePath)) {
    throw new Error(`Resume PDF not found at: ${filePath}`);
  }

  const buffer = readFileSync(filePath);
  const existing = await db.query<{ id: string }>(
    `SELECT id FROM knowledge_sources
     WHERE source_type = 'resume' AND is_latest_resume = true AND is_active = true
     LIMIT 1`
  );

  console.log(`Ingesting resume from ${filePath} (${buffer.length} bytes)...`);
  const result = await ingestDocumentBuffer({
    sourceType: 'resume',
    title: 'Resume — Harish Kumar',
    originalName: path.basename(filePath),
    buffer,
    mimeType: 'application/pdf',
    storageKey: 'public/harish-kumar-cv.pdf',
    replaceSourceId: existing.rows[0]?.id ?? null,
    isLatestResume: true,
  });

  console.log('Resume ingested successfully:', result);
}

main()
  .catch((err) => {
    console.error('Resume ingestion failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
