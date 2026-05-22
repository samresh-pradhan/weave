import React, { useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, StyleSheet
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { bookmarkApi, studyApi } from '../api/bookmarks';
import { useAuthStore } from '../store/auth';

const PLATFORM_ICONS: Record<string, string> = {
  chrome: '🌐', x: '𝕏', instagram: '📸', youtube: '▶️', manual: '📌',
};

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();

  const { data: inboxData, isLoading: inboxLoading, refetch } = useQuery({
    queryKey: ['bookmarks', 'inbox'],
    queryFn: () => bookmarkApi.list({ status: 'inbox', limit: 5 }),
  });

  const { data: suggestions } = useQuery({
    queryKey: ['study-suggestions'],
    queryFn: () => studyApi.suggestions(),
  });

  const { data: topics } = useQuery({
    queryKey: ['topics'],
    queryFn: () => bookmarkApi.topics('inbox,library'),
  });

  const inboxCount = inboxData?.data?.total ?? 0;
  const recentBookmarks = inboxData?.data?.bookmarks?.slice(0, 3) ?? [];
  const studySuggestion = suggestions?.data?.[0] ?? null;

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={inboxLoading} onRefresh={refetch} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.greeting}>Hey {user?.name?.split(' ')[0] || 'there'} 👋</Text>
        <Text style={styles.subheading}>🕸️ Weave</Text>
      </View>

      {/* Inbox count pill */}
      {inboxCount > 0 && (
        <TouchableOpacity style={styles.inboxPill} onPress={() => router.push('/inbox')}>
          <Text style={styles.inboxPillText}>
            {inboxCount} new bookmark{inboxCount !== 1 ? 's' : ''} in your inbox →
          </Text>
        </TouchableOpacity>
      )}

      {/* Study suggestion */}
      {studySuggestion && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>💡 Ready to study</Text>
          <Text style={styles.cardTitle}>
            You've saved {studySuggestion.bookmark_count} things about{' '}
            <Text style={styles.highlight}>"{studySuggestion.topic}"</Text>
          </Text>
          <TouchableOpacity
            style={styles.studyBtn}
            onPress={() => router.push({ pathname: '/study/session', params: { topic: studySuggestion.topic } })}
          >
            <Text style={styles.studyBtnText}>Start Session →</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Recent saves */}
      <Text style={styles.sectionTitle}>Recently saved</Text>
      {recentBookmarks.map((bm) => (
        <TouchableOpacity
          key={bm.id}
          style={styles.bookmarkRow}
          onPress={() => router.push({ pathname: '/bookmark/[id]', params: { id: bm.id } })}
        >
          <Text style={styles.platformIcon}>{PLATFORM_ICONS[bm.source_platform] ?? '🔖'}</Text>
          <View style={styles.bookmarkInfo}>
            <Text style={styles.bookmarkTitle} numberOfLines={1}>{bm.title || bm.url}</Text>
            {bm.summary && <Text style={styles.bookmarkSummary} numberOfLines={2}>{bm.summary}</Text>}
            <View style={styles.tagRow}>
              {bm.tags?.slice(0, 3).map(t => (
                <Text key={t} style={styles.tag}>{t}</Text>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      ))}

      {recentBookmarks.length === 0 && !inboxLoading && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No bookmarks yet.</Text>
          <Text style={styles.emptySubtext}>Connect Chrome or X to start syncing.</Text>
          <TouchableOpacity onPress={() => router.push('/accounts')}>
            <Text style={styles.connectLink}>Connect accounts →</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Top topics */}
      {topics?.data && topics.data.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Your top topics</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.topicScroll}>
            {topics.data.slice(0, 10).map(t => (
              <TouchableOpacity
                key={t.tag}
                style={styles.topicPill}
                onPress={() => router.push({ pathname: '/library', params: { tag: t.tag } })}
              >
                <Text style={styles.topicName}>{t.tag}</Text>
                <Text style={styles.topicCount}>{t.count}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f', padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, paddingTop: 8 },
  greeting: { fontSize: 24, fontWeight: '700', color: '#f5f5f5' },
  subheading: { fontSize: 18, color: '#a78bfa', fontWeight: '600' },
  inboxPill: { backgroundColor: '#1a1a2e', borderWidth: 1, borderColor: '#7c3aed', borderRadius: 20, padding: 12, marginBottom: 16 },
  inboxPillText: { color: '#a78bfa', fontSize: 14, fontWeight: '500', textAlign: 'center' },
  card: { backgroundColor: '#1a1a1a', borderRadius: 16, padding: 16, marginBottom: 20 },
  cardLabel: { fontSize: 11, color: '#888', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.8 },
  cardTitle: { fontSize: 15, color: '#f5f5f5', lineHeight: 22, marginBottom: 12 },
  highlight: { color: '#a78bfa', fontWeight: '600' },
  studyBtn: { backgroundColor: '#7c3aed', borderRadius: 10, padding: 10, alignItems: 'center' },
  studyBtnText: { color: 'white', fontWeight: '600', fontSize: 14 },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: '#888', marginBottom: 12, marginTop: 8, textTransform: 'uppercase', letterSpacing: 0.8 },
  bookmarkRow: { flexDirection: 'row', backgroundColor: '#1a1a1a', borderRadius: 12, padding: 12, marginBottom: 8 },
  platformIcon: { fontSize: 22, marginRight: 12, marginTop: 2 },
  bookmarkInfo: { flex: 1 },
  bookmarkTitle: { fontSize: 14, fontWeight: '600', color: '#f5f5f5', marginBottom: 4 },
  bookmarkSummary: { fontSize: 12, color: '#888', lineHeight: 17, marginBottom: 6 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tag: { backgroundColor: '#2a1f3d', color: '#a78bfa', fontSize: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: '#f5f5f5', fontSize: 16, marginBottom: 4 },
  emptySubtext: { color: '#888', fontSize: 13, marginBottom: 16 },
  connectLink: { color: '#7c3aed', fontSize: 14, fontWeight: '600' },
  topicScroll: { marginBottom: 24 },
  topicPill: { backgroundColor: '#1a1a1a', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  topicName: { color: '#f5f5f5', fontSize: 13 },
  topicCount: { color: '#7c3aed', fontSize: 12, fontWeight: '700' },
});
