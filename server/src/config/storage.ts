import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const localUploadRoot = path.resolve(process.cwd(), env.UPLOAD_DIR);

function sanitizeExt(originalName: string): string {
  const lower = path.extname(originalName).toLowerCase();
  if (lower === '.pdf' || lower === '.docx') return lower;
  return '.bin';
}

function assertSafeKey(storageKey: string): string {
  const cleaned = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
  if (cleaned.includes('..') || cleaned.length === 0) {
    throw new Error('Invalid storage key.');
  }
  return cleaned;
}

function useSupabaseStorage(): boolean {
  return (
    env.STORAGE_PROVIDER === 'supabase' &&
    Boolean(env.SUPABASE_URL) &&
    Boolean(env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

export function getActiveStorageProvider(): 'supabase' | 'local' {
  return useSupabaseStorage() ? 'supabase' : 'local';
}

/**
 * Saves an uploaded file into private storage using a random UUID key.
 * Never exposes a public URL or uses user-supplied filenames on disk.
 */
export async function savePrivateFile(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
}): Promise<string> {
  const key = `docs/${randomUUID()}${sanitizeExt(params.originalName)}`;

  if (useSupabaseStorage()) {
    const baseUrl = env.SUPABASE_URL!.replace(/\/$/, '');
    const uploadUrl = `${baseUrl}/storage/v1/object/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}/${key}`;
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: env.SUPABASE_SERVICE_ROLE_KEY!,
        'Content-Type': params.mimeType,
        'x-upsert': 'true',
      },
      body: new Uint8Array(params.buffer),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Supabase Storage upload failed (${res.status}): ${detail}`);
    }
    return `supabase:${key}`;
  }

  await mkdir(localUploadRoot, { recursive: true });
  const fileName = path.basename(key);
  await writeFile(path.join(localUploadRoot, fileName), params.buffer);
  return `local:${fileName}`;
}

export async function readPrivateFile(storageKey: string): Promise<Buffer> {
  if (storageKey.startsWith('supabase:')) {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Supabase Storage credentials are not configured.');
    }
    const key = assertSafeKey(storageKey.slice('supabase:'.length));
    const baseUrl = env.SUPABASE_URL.replace(/\/$/, '');
    const url = `${baseUrl}/storage/v1/object/authenticated/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}/${key}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      },
    });
    if (!res.ok) {
      throw new Error(`Failed to read file from Supabase Storage (${res.status}).`);
    }
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  }

  if (storageKey.startsWith('local:')) {
    const fileName = path.basename(storageKey.slice('local:'.length));
    const fullPath = path.join(localUploadRoot, fileName);
    return readFile(fullPath);
  }

  // Seeded resume stored at public/harish-kumar-cv.pdf
  if (storageKey === 'public/harish-kumar-cv.pdf') {
    const resumePath = path.resolve(repoRoot, 'public/harish-kumar-cv.pdf');
    return readFile(resumePath);
  }

  throw new Error('Unsupported storage key format.');
}

export async function deletePrivateFile(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey || storageKey === 'public/harish-kumar-cv.pdf') return;

  if (storageKey.startsWith('supabase:')) {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return;
    const key = assertSafeKey(storageKey.slice('supabase:'.length));
    const baseUrl = env.SUPABASE_URL.replace(/\/$/, '');
    const url = `${baseUrl}/storage/v1/object/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}/${key}`;
    await fetch(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      },
    }).catch((err) => {
      console.warn('[Storage] Failed to delete Supabase object:', err instanceof Error ? err.message : err);
    });
    return;
  }

  if (storageKey.startsWith('local:')) {
    const fileName = path.basename(storageKey.slice('local:'.length));
    const fullPath = path.join(localUploadRoot, fileName);
    if (existsSync(fullPath)) {
      await unlink(fullPath).catch(() => {});
    }
  }
}
