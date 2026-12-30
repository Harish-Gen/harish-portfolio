import OpenAI from 'openai';
import { env } from '../config/env.js';

let embeddingClient: OpenAI | null = null;

function getEmbeddingClient(): OpenAI {
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!embeddingClient) {
    embeddingClient = new OpenAI({
      apiKey: env.GEMINI_API_KEY,
      baseURL: env.GEMINI_BASE_URL,
    });
  }
  return embeddingClient;
}

export async function embedText(text: string): Promise<number[]> {
  const client = getEmbeddingClient();
  const response = await client.embeddings.create({
    model: env.GEMINI_EMBEDDING_MODEL,
    input: text,
    dimensions: env.GEMINI_EMBEDDING_DIMS,
  });
  const vector = response.data[0]?.embedding;
  if (!vector || vector.length !== env.GEMINI_EMBEDDING_DIMS) {
    throw new Error(
      `Unexpected embedding dimension: expected ${env.GEMINI_EMBEDDING_DIMS}, got ${vector?.length ?? 0}`
    );
  }
  return vector;
}

export async function embedBatch(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const client = getEmbeddingClient();
  const BATCH_SIZE = 16;
  const results: number[][] = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const slice = texts.slice(i, i + BATCH_SIZE);
    const response = await client.embeddings.create({
      model: env.GEMINI_EMBEDDING_MODEL,
      input: slice,
      dimensions: env.GEMINI_EMBEDDING_DIMS,
    });
    const ordered = [...response.data].sort((a, b) => a.index - b.index);
    for (const item of ordered) {
      if (!item.embedding || item.embedding.length !== env.GEMINI_EMBEDDING_DIMS) {
        throw new Error(
          `Unexpected batch embedding dimension: expected ${env.GEMINI_EMBEDDING_DIMS}, got ${item.embedding?.length ?? 0}`
        );
      }
      results.push(item.embedding);
    }
  }

  return results;
}

/**
 * Serializes a numeric embedding array into pgvector's SQL literal syntax.
 */
export function toVectorSql(vector: number[]): string {
  return `[${vector.map((n) => (Number.isFinite(n) ? n.toFixed(7) : '0')).join(',')}]`;
}
