import React from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  Linking, ActivityIndicator, StyleSheet
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { bookmarkApi } from '../api/bookmarks';

const PLATFORM_ICONS: Record<string, string> = {
  chrome: '🌐', x: '𝕏', instagram: '📸', youtube: '▶️', manual: '📌',
};

export default function BookmarkDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['bookmark', id],
    queryFn: () => bookmarkApi.get(id),
  });

  const updateMutation = useMutation({
    mutationFn: (updates: any) => bookmarkApi.update(id, updates),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookmark', id] });
      queryClient.invalidateQueries({ queryKey: ['bookmarks'] });
    },
  });

  const bm = data?.data;

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#7c3aed" size="large" />
      </View>
    );
  }

  if (!bm) return null;

  return (
    <ScrollView style={styles.container}>
      {/* Source + platform */}
      <View style={styles.metaRow}>
        <Text style={styles.platformIcon}>{PLATFORM_ICONS[bm.source_platform] ?? '🔖'}</Text>
        <Text style={styles.platform}>{bm.source_platform}</Text>
        <Text style={styles.date}>{new Date(bm.saved_at).toLocaleDateString()}</Text>
      </View>

      {/* Title */}
      <Text style={styles.title}>{bm.title || bm.url}</Text>

      {/* Open URL button */}
      <TouchableOpacity style={styles.openBtn} onPress={() => Linking.openURL(bm.url)}>
        <Text style={styles.openBtnText}>Open original →</Text>
      </TouchableOpacity>

      {/* Summary */}
      {bm.summary && (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>AI Summary</Text>
          <Text style={styles.summaryText}>{bm.summary}</Text>
        </View>
      )}

      {/* Tags */}
      {bm.tags?.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Topics</Text>
          <View style={styles.tagRow}>
            {bm.tags.map(t => (
              <TouchableOpacity
                key={t}
                style={styles.tagChip}
                onPress={() => router.push({ pathname: '/library', params: { tag: t } })}
              >
                <Text style={styles.tagText}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Entities */}
      {bm.key_entities?.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Mentioned</Text>
          <View style={styles.tagRow}>
            {bm.key_entities.map(e => (
              <Text key={e} style={styles.entityChip}>{e}</Text>
            ))}
          </View>
        </View>
      )}

      {/* Quick actions */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.actionBtn, bm.is_pinned && styles.actionBtnActive]}
          onPress={() => updateMutation.mutate({ is_pinned: !bm.is_pinned })}
        >
          <Text style={styles.actionBtnText}>{bm.is_pinned ? '📌 Pinned' : '📌 Pin'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, bm.status === 'library' && styles.actionBtnActive]}
          onPress={() => updateMutation.mutate({ status: bm.status === 'library' ? 'inbox' : 'library' })}
        >
          <Text style={styles.actionBtnText}>
            {bm.status === 'library' ? '✓ In Library' : '+ Save to Library'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Related bookmarks — horizontal scroll */}
      {bm.related && bm.related.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Related saves</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {bm.related.map(r => (
              <TouchableOpacity
                key={r.id}
                style={styles.relatedCard}
                onPress={() => router.push({ pathname: '/bookmark/[id]', params: { id: r.id } })}
              >
                <Text style={styles.relatedPlatform}>{PLATFORM_ICONS[r.source_platform] ?? '🔖'}</Text>
                <Text style={styles.relatedTitle} numberOfLines={3}>{r.title || r.url}</Text>
                {r.summary && (
                  <Text style={styles.relatedSummary} numberOfLines={3}>{r.summary}</Text>
                )}
                <Text style={styles.relatedScore}>
                  {Math.round(r.similarity_score * 100)}% match
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f', padding: 20 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f0f0f' },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 6 },
  platformIcon: { fontSize: 16 },
  platform: { color: '#666', fontSize: 12, textTransform: 'capitalize' },
  date: { color: '#555', fontSize: 12, marginLeft: 'auto' },
  title: { fontSize: 22, fontWeight: '700', color: '#f5f5f5', lineHeight: 30, marginBottom: 14 },
  openBtn: { backgroundColor: '#1a1a1a', borderRadius: 10, padding: 12, marginBottom: 20, alignItems: 'center' },
  openBtnText: { color: '#a78bfa', fontWeight: '600', fontSize: 14 },
  summaryCard: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 14, marginBottom: 20, borderLeftWidth: 3, borderLeftColor: '#7c3aed' },
  summaryLabel: { fontSize: 10, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 },
  summaryText: { color: '#d4d4d8', fontSize: 14, lineHeight: 22 },
  section: { marginBottom: 20 },
  sectionLabel: { fontSize: 11, color: '#666', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: { backgroundColor: '#2a1f3d', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  tagText: { color: '#a78bfa', fontSize: 13, fontWeight: '500' },
  entityChip: { backgroundColor: '#1a1a1a', color: '#888', fontSize: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: '#333' },
  actionRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  actionBtn: { flex: 1, backgroundColor: '#1a1a1a', borderRadius: 10, padding: 10, alignItems: 'center', borderWidth: 1, borderColor: '#333' },
  actionBtnActive: { borderColor: '#7c3aed', backgroundColor: '#2a1f3d' },
  actionBtnText: { color: '#a78bfa', fontSize: 13, fontWeight: '500' },
  relatedCard: { width: 180, backgroundColor: '#1a1a1a', borderRadius: 12, padding: 12, marginRight: 10 },
  relatedPlatform: { fontSize: 16, marginBottom: 6 },
  relatedTitle: { fontSize: 13, fontWeight: '600', color: '#f5f5f5', marginBottom: 4 },
  relatedSummary: { fontSize: 11, color: '#888', lineHeight: 16, marginBottom: 8 },
  relatedScore: { fontSize: 11, color: '#7c3aed', fontWeight: '600' },
});
