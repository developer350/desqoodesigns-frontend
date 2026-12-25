import { create } from 'zustand';
import {
  ApiError,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../services/apiClient';
import { authApi } from '../services/authApi';
import { projectsApi } from '../services/projectsApi';
import { stepFileCache } from '../services/stepFileCache';
import type { AuthUser } from '../types/api';
import type { CadUnit } from '../types/cad';
import type { Profile } from '../types/project';
import { useCadStore } from './useCadStore';
import { useProjectsStore } from './useProjectsStore';

function clearSessionData(): void {
  stepFileCache.clear();
  useCadStore.getState().clearModel();
  useProjectsStore.getState().reset();
}

interface AuthState {
  user: AuthUser | null;
  profile: Profile | null;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  initialize: () => Promise<() => void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName?: string) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  updatePreferredUnit: (unit: CadUnit) => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  loading: true,
  initialized: false,
  error: null,

  initialize: async () => {
    const token = getStoredToken();
    if (!token) {
      set({
        user: null,
        profile: null,
        loading: false,
        initialized: true,
        error: null,
      });
      return () => {};
    }

    try {
      const { user, profile } = await authApi.getMe();
      set({
        user,
        profile,
        loading: false,
        initialized: true,
        error: null,
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearStoredToken();
      }
      set({
        user: null,
        profile: null,
        loading: false,
        initialized: true,
        error: null,
      });
    }

    return () => {};
  },

  signIn: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const res = await authApi.signIn(email, password);
      const prevUserId = get().user?.id ?? null;
      if (prevUserId && res.user && prevUserId !== res.user.id) {
        clearSessionData();
      }

      setStoredToken(res.accessToken);
      set({
        user: res.user,
        profile: res.profile,
        loading: false,
        error: null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign in failed';
      set({ loading: false, error: message });
      throw err;
    }
  },

  signUp: async (email, password, fullName) => {
    set({ loading: true, error: null });
    try {
      const res = await authApi.signUp(email, password, fullName);

      if (res.accessToken) {
        const prevUserId = get().user?.id ?? null;
        if (prevUserId && res.user && prevUserId !== res.user.id) {
          clearSessionData();
        }
        setStoredToken(res.accessToken);
        set({
          user: res.user,
          profile: res.profile,
          loading: false,
          error: null,
        });
      } else {
        set({
          loading: false,
          error: null,
        });
      }

      return { needsConfirmation: res.needsConfirmation };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign up failed';
      set({ loading: false, error: message });
      throw err;
    }
  },

  signOut: async () => {
    clearStoredToken();
    clearSessionData();
    set({ user: null, profile: null, loading: false, error: null });
  },

  updatePreferredUnit: async (unit) => {
    try {
      const { profile } = await projectsApi.updateProfile({ preferredUnit: unit });
      set({ profile });
    } catch {
      // Non-fatal
    }
  },

  clearError: () => set({ error: null }),
}));
