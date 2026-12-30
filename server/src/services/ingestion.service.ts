import { createHash } from 'node:crypto';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { getPool } from '../config/db.js';
import { embedBatch, toVectorSql } from './embedding.service.js';
import { detectSectionTitle, extractTextFromBuffer } from './parser.service.js';

export interface IngestDocumentInput {
  sourceType: 'resume' | 'pdf' | 'docx';
  title: string;
  originalName: string;
  buffer: Buffer;
  mimeType: string;
  storageKey?: string | null;
  replaceSourceId?: string | null;
  isLatestResume?: boolean;
  uploadedBy?: string | null;
}

export interface IngestDocumentResult {
  sourceId: string;
  title: string;
  version: number;
  chunkCount: number;
  pageCount?: number;
  needsOcr: boolean;
}

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 800,
  chunkOverlap: 120,
  separators: ['\n\n', '\n', '. ', ' ', ''],
});

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Extracts text, chunks it, generates Gemini embeddings, and atomically swaps
 * the new version into PostgreSQL so old chunks are never mixed with new ones.
 */
export async function ingestDocumentBuffer(
  input: IngestDocumentInput
): Promise<IngestDocumentResult> {
  const db = getPool();
  if (!db) {
    throw new Error('DATABASE_URL is not configured on the server.');
  }

  const checksum = createHash('sha256').update(input.buffer).digest('hex');
  const parsed = await extractTextFromBuffer({
    buffer: input.buffer,
    sourceType: input.sourceType,
  });

  if (!parsed.text || parsed.text.length < 20) {
    throw new Error(
      parsed.needsOcr
        ? 'No selectable text found (appears to be a scanned PDF requiring OCR).'
        : 'Document contains insufficient text to index.'
    );
  }

  const rawChunks = await splitter.splitText(parsed.text);
  const chunks = rawChunks.map((c) => c.trim()).filter((c) => c.length >= 25);
  if (chunks.length === 0) {
    throw new Error('Document produced zero indexable chunks.');
  }

  let lastSection = 'General';
  const preparedChunks = chunks.map((content, index) => {
    const detected = detectSectionTitle(content, lastSection);
    lastSection = detected;
    return {
      index,
      sectionTitle: detected,
      content,
      tokenCount: estimateTokens(content),
    };
  });

  const embeddings = await embedBatch(
    preparedChunks.map((c) => `${input.title} — ${c.sectionTitle}\n${c.content}`)
  );

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    let sourceId = input.replaceSourceId ?? null;
    let nextVersion = 1;

    if (sourceId) {
      const existing = await client.query<{ version: number }>(
        'SELECT version FROM knowledge_sources WHERE id = $1 FOR UPDATE',
        [sourceId]
      );
      if (existing.rowCount && existing.rows[0]) {
        nextVersion = existing.rows[0].version + 1;
        await client.query(
          `UPDATE knowledge_sources
           SET title = $2,
               original_name = $3,
               storage_key = COALESCE($4, storage_key),
               mime_type = $5,
               file_size_bytes = $6,
               version = $7,
               status = 'processing',
               error_message = NULL,
               checksum_sha256 = $8,
               updated_at = now()
           WHERE id = $1`,
          [
            sourceId,
            input.title,
            input.originalName,
            input.storageKey ?? null,
            input.mimeType,
            input.buffer.length,
            nextVersion,
            checksum,
          ]
        );
      } else {
        sourceId = null;
      }
    }

    if (input.isLatestResume) {
      await client.query(
        `UPDATE knowledge_sources
         SET is_latest_resume = false, is_active = false, updated_at = now()
         WHERE is_latest_resume = true AND is_active = true AND ($1::uuid IS NULL OR id <> $1)`,
        [sourceId]
      );
    }

    if (!sourceId) {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO knowledge_sources (
           source_type, title, original_name, storage_key, mime_type,
           file_size_bytes, version, is_active, is_latest_resume, status,
           checksum_sha256, uploaded_by
         ) VALUES ($1,$2,$3,$4,$5,$6,1,true,$7,'processing',$8,$9)
         RETURNING id`,
        [
          input.sourceType,
          input.title,
          input.originalName,
          input.storageKey ?? null,
          input.mimeType,
          input.buffer.length,
          Boolean(input.isLatestResume),
          checksum,
          input.uploadedBy ?? null,
        ]
      );
      sourceId = inserted.rows[0].id;
    }

    for (let i = 0; i < preparedChunks.length; i += 1) {
      const chunk = preparedChunks[i];
      await client.query(
        `INSERT INTO document_chunks (
           source_id, source_version, chunk_index, section_title,
           content, token_count, embedding, metadata
         ) VALUES ($1,$2,$3,$4,$5,$6,$7::vector,$8::jsonb)`,
        [
          sourceId,
          nextVersion,
          chunk.index,
          chunk.sectionTitle,
          chunk.content,
          chunk.tokenCount,
          toVectorSql(embeddings[i]),
          JSON.stringify({
            sourceType: input.sourceType,
            title: input.title,
            originalName: input.originalName,
            section: chunk.sectionTitle,
            pageCount: parsed.pageCount ?? null,
          }),
        ]
      );
    }

    // Mark new version ready, then delete stale previous-version chunks atomically
    await client.query(
      `UPDATE knowledge_sources
       SET status = 'ready',
           is_active = true,
           chunk_count = $2,
           error_message = NULL,
           updated_at = now()
       WHERE id = $1`,
      [sourceId, preparedChunks.length]
    );

    await client.query(
      `DELETE FROM document_chunks
       WHERE source_id = $1 AND source_version <> $2`,
      [sourceId, nextVersion]
    );

    await client.query('COMMIT');

    return {
      sourceId,
      title: input.title,
      version: nextVersion,
      chunkCount: preparedChunks.length,
      pageCount: parsed.pageCount,
      needsOcr: parsed.needsOcr,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
