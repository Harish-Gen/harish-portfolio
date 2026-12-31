import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required').optional(),
  GEMINI_CHAT_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
  GEMINI_EMBEDDING_DIMS: z.coerce.number().int().positive().default(768),
  GEMINI_BASE_URL: z
    .string()
    .url()
    .default('https://generativelanguage.googleapis.com/v1beta/openai/'),
  DATABASE_URL: z.string().min(1).optional(),
  RAG_TOP_K: z.coerce.number().int().min(1).max(12).default(5),
  RAG_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.32),
  // Step 5: Admin Auth & Private Document Storage
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').optional(),
  ADMIN_EMAIL: z.string().email().optional(),
  STORAGE_PROVIDER: z.enum(['local', 'supabase']).default('local'),
  UPLOAD_DIR: z.string().default('./private_uploads'),
  MAX_UPLOAD_MB: z.coerce.number().min(1).max(25).default(10),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_STORAGE_BUCKET: z.string().default('portfolio-documents'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
