import type {
  AuthMeResponse,
  AuthSignInResponse,
  AuthSignUpResponse,
  AuthUser,
} from '../types/api';
import type { Profile } from '../types/project';
import { apiRequest } from './apiClient';

interface RawSignUpResponse {
  accessToken: string | null;
  needsConfirmation?: boolean;
  user: AuthUser | null;
  profile: Profile | null;
}

export const authApi = {
  async signUp(
    email: string,
    password: string,
    fullName?: string,
  ): Promise<AuthSignUpResponse> {
    const trimmedName = fullName?.trim();
    const res = await apiRequest<RawSignUpResponse>('/api/v1/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        ...(trimmedName ? { fullName: trimmedName } : {}),
      }),
    });

    const accessToken = res.accessToken ?? null;
    const needsConfirmation = Boolean(res.needsConfirmation ?? !accessToken);

    return {
      accessToken,
      needsConfirmation,
      user: res.user ?? null,
      profile: res.profile ?? null,
    };
  },

  signIn(email: string, password: string): Promise<AuthSignInResponse> {
    return apiRequest<AuthSignInResponse>('/api/v1/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  getMe(): Promise<AuthMeResponse> {
    return apiRequest<AuthMeResponse>('/api/v1/auth/me');
  },
};
