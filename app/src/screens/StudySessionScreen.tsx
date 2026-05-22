import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ActivityIndicator,
  ScrollView, StyleSheet, Animated
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { studyApi } from '../api/bookmarks';
import { Flashcard } from '../types';

export default function StudySessionScreen() {
  const { topic } = useLocalSearchParams<{ topic: string }>();
  const router = useRouter();
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [completed, setCompleted] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['flashcards', topic],
    queryFn: () => studyApi.flashcards(topic),
  });

  const cards: Flashcard[] = data?.data?.cards ?? [];
  const currentCard = cards[cardIndex];

  const handleNext = () => {
    if (cardIndex < cards.length - 1) {
      setCardIndex(i => i + 1);
      setFlipped(false);
    } else {
      setCompleted(true);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#7c3aed" size="large" />
        <Text style={styles.loadingText}>Generating flashcards for "{topic}"…</Text>
        <Text style={styles.loadingSubtext}>Claude is reading your saves</Text>
      </View>
    );
  }

  if (error || cards.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Couldn't generate cards for this topic.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (completed) {
    return (
      <View style={styles.center}>
        <Text style={styles.completedEmoji}>🎉</Text>
        <Text style={styles.completedTitle}>Session complete!</Text>
        <Text style={styles.completedSub}>You reviewed {cards.length} cards on "{topic}"</Text>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.push({ pathname: '/study/synthesise', params: { topic } })}
        >
          <Text style={styles.primaryBtnText}>Synthesise this topic →</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.back()}>
          <Text style={styles.secondaryBtnText}>Done</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Progress */}
      <View style={styles.progressRow}>
        <Text style={styles.topicLabel}>{topic}</Text>
        <Text style={styles.progress}>{cardIndex + 1} / {cards.length}</Text>
      </View>
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${((cardIndex + 1) / cards.length) * 100}%` }]} />
      </View>

      {/* Card */}
      <TouchableOpacity style={styles.card} onPress={() => setFlipped(f => !f)} activeOpacity={0.9}>
        <Text style={styles.cardSide}>{flipped ? 'Answer' : 'Question'}</Text>
        <Text style={styles.cardText}>{flipped ? currentCard.back : currentCard.front}</Text>
        {!flipped && (
          <Text style={styles.tapHint}>Tap to reveal answer</Text>
        )}
        {flipped && currentCard.source_title && (
          <Text style={styles.source}>From: {currentCard.source_title}</Text>
        )}
      </TouchableOpacity>

      {/* Controls */}
      <View style={styles.controls}>
        {flipped ? (
          <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
            <Text style={styles.nextBtnText}>
              {cardIndex < cards.length - 1 ? 'Next card →' : 'Finish session ✓'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.revealBtn} onPress={() => setFlipped(true)}>
            <Text style={styles.revealBtnText}>Show answer</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.skipBtn} onPress={handleNext}>
          <Text style={styles.skipBtnText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Session note */}
      <Text style={styles.ephemeralNote}>⚡ This session is ephemeral — cards are gone when you close</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f', padding: 20 },
  center: { flex: 1, backgroundColor: '#0f0f0f', justifyContent: 'center', alignItems: 'center', padding: 30 },
  loadingText: { color: '#f5f5f5', fontSize: 16, marginTop: 20, textAlign: 'center' },
  loadingSubtext: { color: '#666', fontSize: 13, marginTop: 6 },
  errorText: { color: '#f87171', fontSize: 15, textAlign: 'center', marginBottom: 20 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  topicLabel: { color: '#a78bfa', fontSize: 14, fontWeight: '600' },
  progress: { color: '#666', fontSize: 14 },
  progressBar: { height: 4, backgroundColor: '#1a1a1a', borderRadius: 2, marginBottom: 32 },
  progressFill: { height: '100%', backgroundColor: '#7c3aed', borderRadius: 2 },
  card: {
    flex: 1, backgroundColor: '#1a1a1a', borderRadius: 20, padding: 28,
    justifyContent: 'center', alignItems: 'center', marginBottom: 24,
    borderWidth: 1, borderColor: '#2a2a2a',
  },
  cardSide: { position: 'absolute', top: 16, left: 20, fontSize: 11, color: '#555', textTransform: 'uppercase', letterSpacing: 1 },
  cardText: { fontSize: 20, fontWeight: '600', color: '#f5f5f5', textAlign: 'center', lineHeight: 30 },
  tapHint: { position: 'absolute', bottom: 20, color: '#444', fontSize: 12 },
  source: { position: 'absolute', bottom: 20, color: '#666', fontSize: 11 },
  controls: { gap: 10, marginBottom: 16 },
  nextBtn: { backgroundColor: '#7c3aed', borderRadius: 14, padding: 16, alignItems: 'center' },
  nextBtnText: { color: 'white', fontWeight: '700', fontSize: 16 },
  revealBtn: { backgroundColor: '#2a1f3d', borderRadius: 14, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#7c3aed' },
  revealBtnText: { color: '#a78bfa', fontWeight: '600', fontSize: 16 },
  skipBtn: { padding: 12, alignItems: 'center' },
  skipBtnText: { color: '#555', fontSize: 14 },
  ephemeralNote: { textAlign: 'center', color: '#444', fontSize: 11, marginBottom: 8 },
  completedEmoji: { fontSize: 60, marginBottom: 16 },
  completedTitle: { fontSize: 26, fontWeight: '700', color: '#f5f5f5', marginBottom: 8 },
  completedSub: { fontSize: 14, color: '#888', textAlign: 'center', marginBottom: 32 },
  primaryBtn: { backgroundColor: '#7c3aed', borderRadius: 14, padding: 16, width: '100%', alignItems: 'center', marginBottom: 10 },
  primaryBtnText: { color: 'white', fontWeight: '700', fontSize: 15 },
  secondaryBtn: { padding: 12 },
  secondaryBtnText: { color: '#666', fontSize: 14 },
  backBtn: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 14, paddingHorizontal: 24 },
  backBtnText: { color: '#a78bfa', fontWeight: '600' },
});
