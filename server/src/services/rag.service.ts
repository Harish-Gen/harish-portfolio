import { getPool } from '../config/db.js';
import { env } from '../config/env.js';
import { embedText, toVectorSql } from './embedding.service.js';

export interface RetrievedChunk {
  id: string;
  sourceId: string;
  sourceType: 'portfolio' | 'resume' | 'pdf' | 'docx';
  title: string;
  sectionTitle: string | null;
  content: string;
  similarity: number;
}

/**
 * Semantic cosine similarity search across active, ready document chunks.
 * Safely returns [] if DATABASE_URL is missing or the database is temporarily unavailable,
 * so the chatbot degrades gracefully to structured portfolio.json facts.
 */
export async function retrieveRelevantChunks(query: string): Promise<RetrievedChunk[]> {
  const db = getPool();
  if (!db) return [];

  try {
    const queryVector = await embedText(query);
    const vectorSql = toVectorSql(queryVector);

    const { rows } = await db.query<{
      id: string;
      source_id: string;
      source_type: 'portfolio' | 'resume' | 'pdf' | 'docx';
      title: string;
      section_title: string | null;
      content: string;
      similarity: number;
    }>(
      `SELECT
         dc.id,
         dc.source_id,
         ks.source_type,
         ks.title,
         dc.section_title,
         dc.content,
         (1 - (dc.embedding <=> $1::vector))::float8 AS similarity
       FROM document_chunks dc
       INNER JOIN knowledge_sources ks ON ks.id = dc.source_id
       WHERE ks.is_active = true
         AND ks.status = 'ready'
         AND dc.source_version = ks.version
         AND (1 - (dc.embedding <=> $1::vector)) >= $2
       ORDER BY dc.embedding <=> $1::vector ASC
       LIMIT $3`,
      [vectorSql, env.RAG_MIN_SIMILARITY, env.RAG_TOP_K]
    );

    return rows.map((row) => ({
      id: row.id,
      sourceId: row.source_id,
      sourceType: row.source_type,
      title: row.title,
      sectionTitle: row.section_title,
      content: row.content,
      similarity: row.similarity,
    }));
  } catch (err) {
    console.warn(
      '[RAG] Vector retrieval skipped (falling back to structured profile):',
      err instanceof Error ? err.message : err
    );
    return [];
  }
}

export function formatContextBlock(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) return '';
  return chunks
    .map((c, idx) => {
      const label = c.sectionTitle ? `${c.title} — ${c.sectionTitle}` : c.title;
      return `<context_data index="${idx + 1}" source="${label.replace(/"/g, "'")}" type="${c.sourceType}">\n${c.content}\n</context_data>`;
    })
    .join('\n\n');
}
