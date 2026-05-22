import React, { useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  ActivityIndicator, StyleSheet, RefreshControl
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { bookmarkApi } from '../api/bookmarks';
import { Bookmark } from '../types';

const PLATFORM_ICONS: Record<string, string> = {
  chrome: '🌐', x: '𝕏', instagram: '📸', youtube: '▶️', manual: '📌',
};

export default function InboxScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['bookmarks', 'inbox', page],
    queryFn: () => bookmarkApi.list({ status: 'inbox', page, limit: 20 }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: any }) =>
      bookmarkApi.update(id, updates),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bookmarks'] }),
  });

  const bookmarks = data?.data?.bookmarks ?? [];
  const total = data?.data?.total ?? 0;

  const renderItem = ({ item }: { item: Bookmark }) => (
    <TouchableOpacity
      style={styles.row}
      onPress={() => router.push({ pathname: '/bookmark/[id]', params: { id: item.id } })}
    >
      <Text style={styles.icon}>{PLATFORM_ICONS[item.source_platform] ?? '🔖'}</Text>
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>{item.title || item.url}</Text>
        {item.summary
          ? <Text style={styles.summary} numberOfLines={2}>{item.summary}</Text>
          : <Text style={styles.enriching}>Enriching…</Text>}
        <View style={styles.tagRow}>
          {item.tags?.slice(0, 3).map(t => (
            <Text key={t} style={styles.tag}>{t}</Text>
          ))}
        </View>
      </View>
      {/* Quick action: move to library */}
      <TouchableOpacity
        style={styles.saveBtn}
        onPress={() => updateMutation.mutate({ id: item.id, updates: { status: 'library' } })}
      >
        <Text style={styles.saveBtnText}>Save</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.heading}>Inbox</Text>
        <Text style={styles.count}>{total} items</Text>
      </View>

      <FlatList
        data={bookmarks}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} />}
        ListEmptyComponent={
          !isLoading ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>Inbox is empty 🎉</Text>
              <Text style={styles.emptySubtext}>New bookmarks from Chrome and X will appear here.</Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          total > page * 20 ? (
            <TouchableOpacity style={styles.loadMore} onPress={() => setPage(p => p + 1)}>
              <Text style={styles.loadMoreText}>Load more</Text>
            </TouchableOpacity>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingBottom: 12 },
  heading: { fontSize: 28, fontWeight: '700', color: '#f5f5f5' },
  count: { fontSize: 13, color: '#666' },
  row: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#1a1a1a', marginHorizontal: 16, marginBottom: 8, borderRadius: 12, padding: 12 },
  icon: { fontSize: 20, marginRight: 10, marginTop: 2 },
  info: { flex: 1 },
  title: { fontSize: 14, fontWeight: '600', color: '#f5f5f5', marginBottom: 4 },
  summary: { fontSize: 12, color: '#888', lineHeight: 17, marginBottom: 6 },
  enriching: { fontSize: 12, color: '#555', fontStyle: 'italic', marginBottom: 6 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tag: { backgroundColor: '#2a1f3d', color: '#a78bfa', fontSize: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  saveBtn: { backgroundColor: '#2a1f3d', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginLeft: 8, justifyContent: 'center' },
  saveBtnText: { color: '#a78bfa', fontSize: 12, fontWeight: '600' },
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyText: { color: '#f5f5f5', fontSize: 18, marginBottom: 8 },
  emptySubtext: { color: '#666', fontSize: 13, textAlign: 'center', paddingHorizontal: 40 },
  loadMore: { margin: 16, padding: 14, backgroundColor: '#1a1a1a', borderRadius: 12, alignItems: 'center' },
  loadMoreText: { color: '#a78bfa', fontWeight: '600' },
});
