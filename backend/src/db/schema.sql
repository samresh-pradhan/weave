-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255),
  name VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- OAuth tokens (for connected accounts)
CREATE TABLE IF NOT EXISTS oauth_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform VARCHAR(50) NOT NULL, -- 'google', 'x', 'instagram', etc.
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  platform_user_id VARCHAR(255),
  platform_username VARCHAR(255),
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, platform)
);

-- Bookmarks (the core table)
CREATE TABLE IF NOT EXISTS bookmarks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT,
  source_platform VARCHAR(50) NOT NULL, -- 'chrome', 'x', 'instagram', 'manual', etc.
  external_id VARCHAR(255), -- platform-specific ID (tweet ID, etc.)

  -- Raw content
  raw_content TEXT,
  image_url TEXT,
  author VARCHAR(255),

  -- AI-enriched fields
  summary TEXT,
  tags TEXT[] DEFAULT '{}',
  key_entities TEXT[] DEFAULT '{}', -- people, products, companies mentioned
  embedding vector(1536),           -- OpenAI text-embedding-3-small dims

  -- Status & lifecycle
  status VARCHAR(20) DEFAULT 'inbox' CHECK (status IN ('inbox', 'library', 'archived')),
  is_read BOOLEAN DEFAULT FALSE,
  is_pinned BOOLEAN DEFAULT FALSE,

  -- Timestamps
  saved_at TIMESTAMPTZ DEFAULT NOW(),           -- when user originally saved it
  enriched_at TIMESTAMPTZ,                      -- when AI enrichment completed
  last_accessed_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(user_id, url, source_platform)
);

-- Related bookmark links (precomputed similarity)
CREATE TABLE IF NOT EXISTS related_bookmarks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  bookmark_id UUID NOT NULL REFERENCES bookmarks(id) ON DELETE CASCADE,
  related_id UUID NOT NULL REFERENCES bookmarks(id) ON DELETE CASCADE,
  similarity_score FLOAT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(bookmark_id, related_id)
);

-- Study sessions (ephemeral log — just for analytics, no card content stored)
CREATE TABLE IF NOT EXISTS study_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic VARCHAR(255) NOT NULL,
  bookmark_ids UUID[] NOT NULL,
  cards_generated INT DEFAULT 0,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

-- Pinned synthesis notes
CREATE TABLE IF NOT EXISTS synthesis_notes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  source_bookmark_ids UUID[] NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_id ON bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_status ON bookmarks(status);
CREATE INDEX IF NOT EXISTS idx_bookmarks_tags ON bookmarks USING GIN(tags);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_status ON bookmarks(user_id, status);
CREATE INDEX IF NOT EXISTS idx_bookmarks_saved_at ON bookmarks(saved_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_embedding ON bookmarks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX IF NOT EXISTS idx_related_bookmark_id ON related_bookmarks(bookmark_id);
CREATE INDEX IF NOT EXISTS idx_oauth_user_platform ON oauth_tokens(user_id, platform);
