-- Portfolio AI Knowledge Assistant — PostgreSQL + pgvector Schema
-- Safe to re-run (idempotent).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 1. Admin users (used in Step 5 Admin Dashboard)
CREATE TABLE IF NOT EXISTS admin_users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'admin',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

-- 2. Knowledge sources (portfolio, resume, uploaded PDF/DOCX)
CREATE TABLE IF NOT EXISTS knowledge_sources (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type      TEXT NOT NULL CHECK (source_type IN ('portfolio', 'resume', 'pdf', 'docx')),
  title            TEXT NOT NULL,
  original_name    TEXT,
  storage_key      TEXT,                              -- Private bucket/path (never public URL)
  mime_type        TEXT,
  file_size_bytes  BIGINT,
  version          INTEGER NOT NULL DEFAULT 1,
  is_active        BOOLEAN NOT NULL DEFAULT true,     -- Safe version swap flag
  is_latest_resume BOOLEAN NOT NULL DEFAULT false,
  status           TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  error_message    TEXT,
  chunk_count      INTEGER NOT NULL DEFAULT 0,
  checksum_sha256  TEXT,
  uploaded_by      UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Embedded document chunks (768 dims matches gemini-embedding-001 with outputDimensionality=768)
CREATE TABLE IF NOT EXISTS document_chunks (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id      UUID NOT NULL REFERENCES knowledge_sources(id) ON DELETE CASCADE,
  source_version INTEGER NOT NULL,
  chunk_index    INTEGER NOT NULL,
  section_title  TEXT,
  content        TEXT NOT NULL,
  token_count    INTEGER,
  embedding      vector(768) NOT NULL,
  metadata       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chunks_source_version
  ON document_chunks (source_id, source_version);

-- HNSW cosine index (supports fast approximate NN even on small tables, unlike ivfflat)
CREATE INDEX IF NOT EXISTS idx_chunks_embedding_hnsw
  ON document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_sources_active_status
  ON knowledge_sources (is_active, status);

-- Only one latest resume at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_single_latest_resume
  ON knowledge_sources (is_latest_resume)
  WHERE is_latest_resume = true AND is_active = true;

-- 4. Chat sessions (scoped by anonymous visitor_id cookie/header)
CREATE TABLE IF NOT EXISTS chat_sessions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_visitor_updated
  ON chat_sessions (visitor_id, updated_at DESC);

-- 5. Chat messages
CREATE TABLE IF NOT EXISTS chat_messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content     TEXT NOT NULL,
  sources     JSONB NOT NULL DEFAULT '[]'::jsonb,
  token_usage JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_session_created
  ON chat_messages (session_id, created_at ASC);
