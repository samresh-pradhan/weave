export type BookmarkStatus = 'inbox' | 'library' | 'archived';
export type Platform = 'chrome' | 'x' | 'instagram' | 'youtube' | 'manual';

export interface User {
  id: string;
  email: string;
  name?: string;
  created_at: Date;
}

export interface OAuthToken {
  id: string;
  user_id: string;
  platform: Platform;
  access_token: string;
  refresh_token?: string;
  token_expires_at?: Date;
  platform_user_id?: string;
  platform_username?: string;
  last_synced_at?: Date;
}

export interface Bookmark {
  id: string;
  user_id: string;
  url: string;
  title?: string;
  source_platform: Platform;
  external_id?: string;
  raw_content?: string;
  image_url?: string;
  author?: string;
  summary?: string;
  tags: string[];
  key_entities: string[];
  status: BookmarkStatus;
  is_read: boolean;
  is_pinned: boolean;
  saved_at: Date;
  enriched_at?: Date;
  last_accessed_at?: Date;
  created_at: Date;
}

export interface RelatedBookmark extends Bookmark {
  similarity_score: number;
}

export interface StudySession {
  id: string;
  user_id: string;
  topic: string;
  bookmark_ids: string[];
  cards_generated: number;
  started_at: Date;
  closed_at?: Date;
}

export interface Flashcard {
  front: string;
  back: string;
  source_url?: string;
  source_title?: string;
}

export interface SynthesisNote {
  id: string;
  user_id: string;
  topic: string;
  content: string;
  source_bookmark_ids: string[];
  created_at: Date;
}

// API types
export interface AuthRequest {
  email: string;
  password: string;
}

export interface JWTPayload {
  userId: string;
  email: string;
}

export interface EnrichmentJobData {
  bookmarkId: string;
  url: string;
  userId: string;
}

export interface SyncJobData {
  userId: string;
  platform: Platform;
}
