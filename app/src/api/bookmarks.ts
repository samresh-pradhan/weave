import api from './client';
import { Bookmark, Topic, SearchResult, RelatedBookmark } from '../types';

export const bookmarkApi = {
  list: (params: { status?: string; page?: number; limit?: number; tag?: string }) =>
    api.get<{ bookmarks: Bookmark[]; total: number }>('/bookmarks', { params }),

  get: (id: string) =>
    api.get<Bookmark & { related: RelatedBookmark[] }>(`/bookmarks/${id}`),

  add: (data: { url: string; title?: string; source_platform?: string }) =>
    api.post<{ id: string }>('/bookmarks', data),

  update: (id: string, data: { status?: string; is_read?: boolean; is_pinned?: boolean }) =>
    api.patch(`/bookmarks/${id}`, data),

  delete: (id: string) =>
    api.delete(`/bookmarks/${id}`),

  topics: (status?: string) =>
    api.get<Topic[]>('/bookmarks/topics', { params: { status } }),

  search: (q: string) =>
    api.get<SearchResult[]>('/bookmarks/search', { params: { q } }),
};

export const studyApi = {
  suggestions: () =>
    api.get<Array<{ topic: string; bookmark_count: number; last_session: string | null }>>('/study/suggestions'),

  flashcards: (topic: string) =>
    api.post<{ topic: string; cards: Array<{ front: string; back: string; source_url: string; source_title: string }> }>('/study/flashcards', { topic }),

  synthesise: (topic: string, pin: boolean = false) =>
    api.post<{ topic: string; content: string; source_count: number; pinned: boolean; note_id: string | null }>('/study/synthesise', { topic, pin }),

  notes: () =>
    api.get('/study/notes'),

  deleteNote: (id: string) =>
    api.delete(`/study/notes/${id}`),
};

export const oauthApi = {
  connections: () =>
    api.get<Array<{ platform: string; platform_username: string; last_synced_at: string }>>('/oauth/connections'),

  xAuthorize: () =>
    api.get<{ url: string }>('/oauth/x/authorize'),

  googleAuthorize: () =>
    api.get<{ url: string }>('/oauth/google/authorize'),

  disconnect: (platform: string) =>
    api.delete(`/oauth/${platform}`),
};
