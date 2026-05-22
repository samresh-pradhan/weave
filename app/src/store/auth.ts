import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import api from '../api/client';

interface User {
  id: string;
  email: string;
  name?: string;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  loadStoredToken: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  isLoading: true,

  loadStoredToken: async () => {
    try {
      const token = await SecureStore.getItemAsync('weave_token');
      if (token) {
        const res = await api.get('/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        set({ token, user: res.data, isLoading: false });
      } else {
        set({ isLoading: false });
      }
    } catch {
      await SecureStore.deleteItemAsync('weave_token');
      set({ token: null, user: null, isLoading: false });
    }
  },

  login: async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token, user } = res.data;
    await SecureStore.setItemAsync('weave_token', token);
    set({ token, user });
  },

  register: async (email, password, name) => {
    const res = await api.post('/auth/register', { email, password, name });
    const { token, user } = res.data;
    await SecureStore.setItemAsync('weave_token', token);
    set({ token, user });
  },

  logout: async () => {
    await SecureStore.deleteItemAsync('weave_token');
    set({ token: null, user: null });
  },
}));
