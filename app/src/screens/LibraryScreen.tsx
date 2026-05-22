import React, { useState } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  ScrollView, StyleSheet, ActivityIndicator
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { bookmarkApi } from '../api/bookmarks';

export default function LibraryScreen() {
  const router = useRouter();
  const { tag: initialTag } = useLocalSearchParams<{ tag?: string }>();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState(initialTag || '');
  const [isSearching, setIsSearching] = useState(false);

  const { data: topics } = useQuery({
    queryKey: ['topics', 'library'],
    queryFn: () => bookmarkApi.topics('library'),
  });

  const { data: searchResults, isLoading: searchLoading } = useQuery({
    queryKey: ['search', searchQuery],
    queryFn: () => bookmarkApi.search(searchQuery),
    enabled: searchQuery.length > 2,
  });

  const { data: tagResults, isLoading: tagLoading } = useQuery({
    queryKey: ['bookmarks', 'library', selectedTag],
    queryFn: () => bookmarkApi.list({ status: 'library', tag: selectedTag, limit: 30 }),
    enabled: !!selectedTag,
  });

  const topicList = topics?.data ?? [];
  const activeBookmarks = searchQuery.length > 2
    ? (searchResults?.data ?? [])
    : (tagResults?.data?.bookmarks ?? []);
  const isLoading = searchLoading || tagLoading;

  return (
    <View style={styles.container}>
      {/* Search bar */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search your knowledge..."
          placeholderTextColor="#555"
          value={searchQuery}
          onChangeText={(t) => { setSearchQuery(t); setIsSearching(t.length > 0); }}
          onFocus={() => setIsSearching(true)}
        />
        {isSearching && (
          <TouchableOpacity onPress={() => { setSearchQuery(''); setIsSearching(false); }}>
            <Text style={styles.clearSearch}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Topic clusters */}
      {!isSearching && (
        <>
          <Text style={styles.sectionLabel}>Topics</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.topicScroll}>
            <TouchableOpacity
              style={[styles.topicChip, !selectedTag && styles.topicChipActive]}
              onPress={() => setSelectedTag('')}
            >
              <Text style={[styles.topicChipText, !selectedTag && styles.topicChipTextActive]}>All</Text>
            </TouchableOpacity>
            {topicList.map(t => (
              <TouchableOpacity
                key={t.tag}
                style={[styles.topicChip, selectedTag === t.tag && styles.topicChipActive]}
                onPress={() => setSelectedTag(t.tag)}
              >
                <Text style={[styles.topicChipText, selectedTag === t.tag && styles.topicChipTextActive]}>
                  {t.tag}
                </Text>
                <Text style={styles.topicCount}>{t.count}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Study / Synthesise CTAs for selected topic */}
          {selectedTag && (
            <View style={styles.ctaRow}>
              <TouchableOpacity
                style={styles.ctaBtn}
                onPress={() => router.push({ pathname: '/study/session', params: { topic: selectedTag } })}
              >
                <Text style={styles.ctaBtnText}>⚡ Study Session</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ctaBtn, styles.ctaBtnSecondary]}
                onPress={() => router.push({ pathname: '/study/synthesise', params: { topic: selectedTag } })}
              >
                <Text style={styles.ctaBtnText}>🧠 Synthesise</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}

      {/* Results */}
      {isLoading ? (
        <ActivityIndicator color="#7c3aed" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={activeBookmarks}
          keyExtractor={(item: any) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.row}
              onPress={() => router.push({ pathname: '/bookmark/[id]', params: { id: item.id } })}
            >
              <View style={styles.rowContent}>
                <Text style={styles.rowTitle} numberOfLines={2}>{item.title || item.url}</Text>
                {item.summary && <Text style={styles.rowSummary} numberOfLines={2}>{item.summary}</Text>}
                <View style={styles.tagRow}>
                  {item.tags?.slice(0, 3).map((t: string) => (
                    <Text key={t} style={styles.tag}>{t}</Text>
                  ))}
                </View>
              </View>
              {'score' in item && (
                <Text style={styles.score}>{Math.round((item as any).score * 100)}%</Text>
              )}
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {isSearching ? 'No results found' : 'No bookmarks in library yet'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f', paddingTop: 16 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', marginHorizontal: 16, borderRadius: 12, paddingHorizontal: 14, marginBottom: 16 },
  searchInput: { flex: 1, color: '#f5f5f5', fontSize: 15, paddingVertical: 12 },
  clearSearch: { color: '#666', fontSize: 16, paddingLeft: 8 },
  sectionLabel: { fontSize: 11, color: '#666', marginLeft: 16, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.8 },
  topicScroll: { paddingLeft: 16, marginBottom: 12 },
  topicChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#1a1a1a', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7, marginRight: 8 },
  topicChipActive: { backgroundColor: '#2a1f3d', borderWidth: 1, borderColor: '#7c3aed' },
  topicChipText: { color: '#888', fontSize: 13 },
  topicChipTextActive: { color: '#a78bfa', fontWeight: '600' },
  topicCount: { color: '#7c3aed', fontSize: 11, fontWeight: '700' },
  ctaRow: { flexDirection: 'row', gap: 8, marginHorizontal: 16, marginBottom: 14 },
  ctaBtn: { flex: 1, backgroundColor: '#7c3aed', borderRadius: 10, padding: 10, alignItems: 'center' },
  ctaBtnSecondary: { backgroundColor: '#2a1f3d', borderWidth: 1, borderColor: '#7c3aed' },
  ctaBtnText: { color: 'white', fontWeight: '600', fontSize: 13 },
  row: { flexDirection: 'row', backgroundColor: '#1a1a1a', marginHorizontal: 16, marginBottom: 8, borderRadius: 12, padding: 12 },
  rowContent: { flex: 1 },
  rowTitle: { fontSize: 14, fontWeight: '600', color: '#f5f5f5', marginBottom: 4 },
  rowSummary: { fontSize: 12, color: '#888', lineHeight: 17, marginBottom: 6 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tag: { backgroundColor: '#2a1f3d', color: '#a78bfa', fontSize: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  score: { color: '#7c3aed', fontSize: 12, fontWeight: '700', marginLeft: 8 },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { color: '#666', fontSize: 15 },
});
