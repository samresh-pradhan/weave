export type BookmarkStatus = 'inbox' | 'library' | 'archived';
export type Platform = 'chrome' | 'x' | 'instagram' | 'youtube' | 'manual';

export interface Bookmark {
  id: string;
  url: string;
  title?: string;
  source_platform: Platform;
  summary?: string;
  tags: string[];
  key_entities: string[];
  image_url?: string;
  author?: string;
  status: BookmarkStatus;
  is_read: boolean;
  is_pinned: boolean;
  saved_at: string;
  enriched_at?: string;
}

export interface RelatedBookmark {
  id: string;
  url: string;
  title?: string;
  source_platform: Platform;
  summary?: string;
  tags: string[];
  image_url?: string;
  similarity_score: number;
}

export interface Topic {
  tag: string;
  count: number;
  last_saved: string;
}

export interface SearchResult extends Bookmark {
  score: number;
}

export interface Flashcard {
  front: string;
  back: string;
  source_url?: string;
  source_title?: string;
}

export interface StudySuggestion {
  topic: string;
  bookmark_count: number;
  last_session: string | null;
}
