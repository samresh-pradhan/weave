import React from 'react';
import {
  View, Text, TouchableOpacity, ScrollView,
  ActivityIndicator, Alert, StyleSheet, Linking
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { oauthApi } from '../api/bookmarks';
import { useAuthStore } from '../store/auth';
import api from '../api/client';

const PLATFORMS = [
  { id: 'x', name: 'X (Twitter)', icon: '𝕏', description: 'Sync your bookmarked tweets' },
  { id: 'google', name: 'Google / Chrome', icon: '🌐', description: 'Sync via Chrome extension + Google Bookmarks' },
];

export default function AccountsScreen() {
  const { user, logout } = useAuthStore();
  const queryClient = useQueryClient();

  const { data: connections, isLoading } = useQuery({
    queryKey: ['connections'],
    queryFn: () => oauthApi.connections(),
  });

  const disconnectMutation = useMutation({
    mutationFn: (platform: string) => oauthApi.disconnect(platform),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['connections'] }),
  });

  const connectedPlatforms = new Set(connections?.data?.map(c => c.platform) ?? []);

  const handleConnect = async (platform: string) => {
    try {
      const res = platform === 'x'
        ? await oauthApi.xAuthorize()
        : await oauthApi.googleAuthorize();
      await Linking.openURL(res.data.url);
    } catch {
      Alert.alert('Error', 'Could not start OAuth flow. Is the server running?');
    }
  };

  const handleDisconnect = (platform: string) => {
    Alert.alert(
      'Disconnect',
      `Remove your ${platform} connection? Existing bookmarks will remain.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: () => disconnectMutation.mutate(platform) },
      ]
    );
  };

  const getConnectionInfo = (platform: string) =>
    connections?.data?.find(c => c.platform === platform);

  return (
    <ScrollView style={styles.container}>
      {/* User info */}
      <View style={styles.userCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user?.name?.[0] || user?.email?.[0] || '?'}</Text>
        </View>
        <View>
          <Text style={styles.userName}>{user?.name || 'Weave User'}</Text>
          <Text style={styles.userEmail}>{user?.email}</Text>
        </View>
      </View>

      {/* Connected accounts */}
      <Text style={styles.sectionLabel}>Connected Accounts</Text>

      {isLoading ? (
        <ActivityIndicator color="#7c3aed" style={{ marginTop: 20 }} />
      ) : (
        PLATFORMS.map(platform => {
          const info = getConnectionInfo(platform.id);
          const isConnected = connectedPlatforms.has(platform.id);

          return (
            <View key={platform.id} style={styles.platformCard}>
              <Text style={styles.platformIcon}>{platform.icon}</Text>
              <View style={styles.platformInfo}>
                <Text style={styles.platformName}>{platform.name}</Text>
                <Text style={styles.platformDesc}>{platform.description}</Text>
                {isConnected && info && (
                  <Text style={styles.syncInfo}>
                    {info.platform_username && `@${info.platform_username} · `}
                    {info.last_synced_at
                      ? `Last synced ${new Date(info.last_synced_at).toLocaleDateString()}`
                      : 'Syncing...'}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={[styles.connectBtn, isConnected && styles.connectedBtn]}
                onPress={() => isConnected ? handleDisconnect(platform.id) : handleConnect(platform.id)}
              >
                <Text style={[styles.connectBtnText, isConnected && styles.connectedBtnText]}>
                  {isConnected ? 'Connected ✓' : 'Connect'}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {/* Chrome extension note */}
      <View style={styles.infoBox}>
        <Text style={styles.infoTitle}>📌 Chrome Extension</Text>
        <Text style={styles.infoText}>
          For local Chrome bookmarks, install the Weave Chrome extension and log in with your email and password.
          It syncs automatically every 3 hours.
        </Text>
      </View>

      {/* Sign out */}
      <TouchableOpacity style={styles.signOutBtn} onPress={logout}>
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f0f0f', padding: 20 },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 28, paddingTop: 8 },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#7c3aed', justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: 'white', fontSize: 20, fontWeight: '700' },
  userName: { fontSize: 17, fontWeight: '600', color: '#f5f5f5' },
  userEmail: { fontSize: 13, color: '#888' },
  sectionLabel: { fontSize: 11, color: '#666', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },
  platformCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a1a', borderRadius: 14, padding: 14, marginBottom: 10, gap: 12 },
  platformIcon: { fontSize: 24, width: 32, textAlign: 'center' },
  platformInfo: { flex: 1 },
  platformName: { fontSize: 15, fontWeight: '600', color: '#f5f5f5', marginBottom: 2 },
  platformDesc: { fontSize: 12, color: '#888' },
  syncInfo: { fontSize: 11, color: '#7c3aed', marginTop: 3 },
  connectBtn: { backgroundColor: '#7c3aed', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  connectedBtn: { backgroundColor: '#2a1f3d', borderWidth: 1, borderColor: '#7c3aed' },
  connectBtnText: { color: 'white', fontSize: 13, fontWeight: '600' },
  connectedBtnText: { color: '#a78bfa' },
  infoBox: { backgroundColor: '#1a1a1a', borderRadius: 12, padding: 14, marginTop: 8, marginBottom: 20, borderLeftWidth: 3, borderLeftColor: '#7c3aed' },
  infoTitle: { color: '#f5f5f5', fontWeight: '600', marginBottom: 6 },
  infoText: { color: '#888', fontSize: 13, lineHeight: 19 },
  signOutBtn: { marginTop: 8, marginBottom: 40, padding: 14, alignItems: 'center' },
  signOutText: { color: '#f87171', fontSize: 15, fontWeight: '500' },
});
