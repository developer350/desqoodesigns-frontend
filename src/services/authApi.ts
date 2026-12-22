import type { Profile } from '../types/project';
import {
  apiRequest,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from './apiClient';

export { clearStoredToken, getStoredToken, setStoredToken };

export interface AuthUser {
  id: string;
  email: string;
  fullName?: string | null;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
  profile: Profile;
}

export interface MeResponse {
  user: AuthUser;
  profile: Profile;
}

export const authApi = {
  signUp(email: string, password: string, fullName?: string): Promise<AuthResponse> {
    const trimmedName = fullName?.trim();
    return apiRequest<AuthResponse>('/api/v1/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        ...(trimmedName ? { fullName: trimmedName } : {}),
      }),
    });
  },

  signIn(email: string, password: string): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/api/v1/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  getMe(): Promise<MeResponse> {
    return apiRequest<MeResponse>('/api/v1/auth/me');
  },
};
