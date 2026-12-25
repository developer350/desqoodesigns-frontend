import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  API_BASE_URL,
  ApiError,
  TOKEN_STORAGE_KEY,
  apiRequest,
  clearStoredToken,
  getStoredToken,
  resolveApiUrl,
  setStoredToken,
} from '../src/services/apiClient';
import { projectsApi } from '../src/services/projectsApi';
import { stepFileCache } from '../src/services/stepFileCache';
import { useAuthStore } from '../src/store/useAuthStore';
import { useCadStore } from '../src/store/useCadStore';
import { useProjectsStore } from '../src/store/useProjectsStore';
import type { AuthUser } from '../src/types/api';
import type { Profile } from '../src/types/project';

const mockUser: AuthUser = {
  id: 'user-123',
  email: 'engineer@desqoo.dev',
};

const mockProfile: Profile = {
  id: 'user-123',
  email: 'engineer@desqoo.dev',
  full_name: 'Test Engineer',
  avatar_url: null,
  preferred_unit: 'mm',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('Backend REST Auth & API Client', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    clearStoredToken();

    useAuthStore.setState({
      user: null,
      profile: null,
      loading: false,
      initialized: false,
      error: null,
    });
    stepFileCache.clear();
    useCadStore.getState().clearModel();
    useProjectsStore.getState().reset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearStoredToken();
  });

  it('apiRequest attaches Authorization Bearer header from stored token and clears token on 401', async () => {
    setStoredToken('backend-jwt-token-1');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Invalid token' } }),
          { status: 401 },
        ),
      );
    globalThis.fetch = fetchMock;

    await apiRequest('/api/v1/projects');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE_URL}/api/v1/projects`);
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBe('Bearer backend-jwt-token-1');
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('backend-jwt-token-1');

    await expect(apiRequest('/api/v1/projects')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
    expect(getStoredToken()).toBeNull();
  });

  it('useAuthStore.initialize sets unauthenticated state when no stored token exists', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    const unsubscribe = await useAuthStore.getState().initialize();

    expect(fetchMock).not.toHaveBeenCalled();
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.profile).toBeNull();
    expect(state.initialized).toBe(true);
    expect(state.loading).toBe(false);

    unsubscribe();
  });

  it('useAuthStore.initialize restores user and profile via GET /api/v1/auth/me when token exists', async () => {
    setStoredToken('valid-backend-jwt');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ user: mockUser, profile: mockProfile }), { status: 200 }),
    );
    globalThis.fetch = fetchMock;

    await useAuthStore.getState().initialize();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_BASE_URL}/api/v1/auth/me`);
    const state = useAuthStore.getState();
    expect(state.user).toEqual(mockUser);
    expect(state.profile).toEqual(mockProfile);
    expect(state.initialized).toBe(true);
  });

  it('useAuthStore.initialize clears stored token on 401/403 ApiError but preserves token on 500 error', async () => {
    setStoredToken('expired-jwt');
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
        { status: 401 },
      ),
    );

    await useAuthStore.getState().initialize();
    expect(getStoredToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().initialized).toBe(true);

    setStoredToken('valid-jwt-server-down');
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Server down' } }),
        { status: 500 },
      ),
    );

    await useAuthStore.getState().initialize();
    expect(getStoredToken()).toBe('valid-jwt-server-down');
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().initialized).toBe(true);
  });

  it('useAuthStore.signUp returns needsConfirmation: true when no accessToken is returned', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: null,
          needsConfirmation: true,
          user: null,
          profile: null,
        }),
        { status: 201 },
      ),
    );

    const result = await useAuthStore
      .getState()
      .signUp('engineer@desqoo.dev', 'secret123', 'Test Engineer');

    expect(result).toEqual({ needsConfirmation: true });
    expect(getStoredToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('useAuthStore.signUp stores token, sets user/profile, and returns needsConfirmation: false when accessToken is returned', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: 'signup-jwt',
          user: mockUser,
          profile: mockProfile,
        }),
        { status: 201 },
      ),
    );
    globalThis.fetch = fetchMock;

    const result = await useAuthStore
      .getState()
      .signUp('engineer@desqoo.dev', 'secret123', 'Test Engineer');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE_URL}/api/v1/auth/signup`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'engineer@desqoo.dev',
      password: 'secret123',
      fullName: 'Test Engineer',
    });

    expect(result).toEqual({ needsConfirmation: false });
    expect(getStoredToken()).toBe('signup-jwt');
    expect(useAuthStore.getState().user).toEqual(mockUser);
    expect(useAuthStore.getState().profile).toEqual(mockProfile);
  });

  it('useAuthStore.signIn stores token and sets user/profile, and signOut clears token and session data', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: 'signin-jwt',
          user: mockUser,
          profile: mockProfile,
        }),
        { status: 200 },
      ),
    );
    globalThis.fetch = fetchMock;

    await useAuthStore.getState().signIn('engineer@desqoo.dev', 'secret123');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE_URL}/api/v1/auth/signin`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'engineer@desqoo.dev',
      password: 'secret123',
    });

    expect(getStoredToken()).toBe('signin-jwt');
    expect(useAuthStore.getState().user).toEqual(mockUser);
    expect(useAuthStore.getState().profile).toEqual(mockProfile);

    stepFileCache.set('file-1', {
      filename: 'part.step',
      sizeBytes: 8,
      buffer: new ArrayBuffer(8),
    });
    useProjectsStore.setState({ total: 2 });

    await useAuthStore.getState().signOut();

    expect(getStoredToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().profile).toBeNull();
    expect(stepFileCache.get('file-1')).toBeUndefined();
    expect(useProjectsStore.getState().total).toBe(0);
  });

  it('projectsApi.uploadToSignedUrl PUTs directly to upload URL with application/step and no x-upsert', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    globalThis.fetch = fetchMock;

    const signedUrl = 'https://api.desqoo.dev/api/v1/storage/upload/step-files/u1/part.step?token=tok123';
    const payload = new TextEncoder().encode('ISO-10303-21;\nENDSEC;\n').buffer;
    await projectsApi.uploadToSignedUrl(signedUrl, payload);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(signedUrl);
    expect(init.method).toBe('PUT');
    const headers = init.headers as Record<string, string>;
    expect(headers['Content-Type']).toBe('application/step');
    expect(headers['x-upsert']).toBeUndefined();
  });

  it('resolveApiUrl rejects protocol-relative URLs', () => {
    expect(() => resolveApiUrl('//evil.example.com/steal')).toThrow(ApiError);
    expect(resolveApiUrl('/api/v1/projects')).toContain('/api/v1/projects');
  });
});
