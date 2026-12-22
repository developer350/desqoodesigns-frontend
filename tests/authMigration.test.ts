import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  API_BASE_URL,
  TOKEN_STORAGE_KEY,
  ApiError,
  apiRequest,
  clearStoredToken,
  getStoredToken,
  resolveApiUrl,
  setStoredToken,
} from '../src/services/apiClient';
import { authApi } from '../src/services/authApi';
import { projectsApi } from '../src/services/projectsApi';
import { useAuthStore } from '../src/store/useAuthStore';
import { stepFileCache } from '../src/services/stepFileCache';
import { useProjectsStore } from '../src/store/useProjectsStore';

const mockUser = {
  id: 'user-123',
  email: 'engineer@desqoo.dev',
  fullName: 'Test Engineer',
};

const mockProfile = {
  id: 'user-123',
  email: 'engineer@desqoo.dev',
  full_name: 'Test Engineer',
  avatar_url: null,
  preferred_unit: 'mm' as const,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('Backend REST Auth Migration', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      user: null,
      profile: null,
      loading: false,
      initialized: false,
      error: null,
    });
    stepFileCache.clear();
    useProjectsStore.getState().reset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('stores, reads, and clears JWT under desqoo_auth_token', () => {
    expect(getStoredToken()).toBeNull();
    setStoredToken('jwt-abc');
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('jwt-abc');
    expect(getStoredToken()).toBe('jwt-abc');
    clearStoredToken();
    expect(getStoredToken()).toBeNull();
  });

  it('apiRequest attaches Authorization Bearer header from localStorage', async () => {
    setStoredToken('jwt-token-1');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    globalThis.fetch = fetchMock;

    await apiRequest('/api/v1/projects');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE_URL}/api/v1/projects`);
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBe('Bearer jwt-token-1');
  });

  it('useAuthStore.initialize sets unauthenticated state when no token is stored', async () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    await useAuthStore.getState().initialize();

    expect(fetchMock).not.toHaveBeenCalled();
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.profile).toBeNull();
    expect(state.initialized).toBe(true);
    expect(state.loading).toBe(false);
  });

  it('useAuthStore.initialize restores user and profile via /api/v1/auth/me', async () => {
    setStoredToken('valid-jwt');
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

  it('useAuthStore.initialize clears token on 401 from /api/v1/auth/me', async () => {
    setStoredToken('expired-jwt');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Invalid token' } }),
        { status: 401 },
      ),
    );
    globalThis.fetch = fetchMock;

    await useAuthStore.getState().initialize();

    expect(getStoredToken()).toBeNull();
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.profile).toBeNull();
    expect(state.initialized).toBe(true);
  });

  it('useAuthStore.signUp stores token, sets user/profile, and returns needsConfirmation: false', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ accessToken: 'signup-jwt', user: mockUser, profile: mockProfile }),
        { status: 201 },
      ),
    );
    globalThis.fetch = fetchMock;

    const result = await useAuthStore
      .getState()
      .signUp('engineer@desqoo.dev', 'secret123', 'Test Engineer');

    expect(result).toEqual({ needsConfirmation: false });
    expect(getStoredToken()).toBe('signup-jwt');
    expect(useAuthStore.getState().user).toEqual(mockUser);
    expect(useAuthStore.getState().profile).toEqual(mockProfile);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_BASE_URL}/api/v1/auth/signup`);
  });

  it('useAuthStore.signIn stores token and sets user/profile, and signOut clears them', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ accessToken: 'signin-jwt', user: mockUser, profile: mockProfile }),
        { status: 200 },
      ),
    );
    globalThis.fetch = fetchMock;

    await useAuthStore.getState().signIn('engineer@desqoo.dev', 'secret123');
    expect(getStoredToken()).toBe('signin-jwt');
    expect(useAuthStore.getState().user).toEqual(mockUser);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_BASE_URL}/api/v1/auth/signin`);

    stepFileCache.set('file-1', {
      filename: 'part.step',
      sizeBytes: 8,
      buffer: new ArrayBuffer(8),
    });
    await useAuthStore.getState().signOut();

    expect(getStoredToken()).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().profile).toBeNull();
    expect(stepFileCache.get('file-1')).toBeUndefined();
  });

  it('projectsApi.uploadToSignedUrl supports relative /api/v1/storage/upload URLs with application/step', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    globalThis.fetch = fetchMock;

    const payload = new TextEncoder().encode('ISO-10303-21;\nENDSEC;\n').buffer;
    await projectsApi.uploadToSignedUrl('/api/v1/storage/upload?token=tok123', payload);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE_URL}/api/v1/storage/upload?token=tok123`);
    expect(init.method).toBe('PUT');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/step');
  });

  it('authApi exposes signUp, signIn, and getMe', () => {
    expect(typeof authApi.signUp).toBe('function');
    expect(typeof authApi.signIn).toBe('function');
    expect(typeof authApi.getMe).toBe('function');
  });

  it('apiRequest clears stored token on 401 response', async () => {
    setStoredToken('stale-jwt');
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
        { status: 401 },
      ),
    );

    await expect(apiRequest('/api/v1/projects')).rejects.toBeInstanceOf(ApiError);
    expect(getStoredToken()).toBeNull();
  });

  it('useAuthStore.initialize preserves token on transient 500 error and clears on 403', async () => {
    setStoredToken('valid-jwt');
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Server error' } }),
        { status: 500 },
      ),
    );

    await useAuthStore.getState().initialize();
    expect(getStoredToken()).toBe('valid-jwt');

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Forbidden' } }),
        { status: 403 },
      ),
    );

    await useAuthStore.getState().initialize();
    expect(getStoredToken()).toBeNull();
  });

  it('resolveApiUrl rejects protocol-relative URLs', () => {
    expect(() => resolveApiUrl('//evil.example.com/steal')).toThrow(ApiError);
    expect(resolveApiUrl('/api/v1/projects')).toContain('/api/v1/projects');
  });
});
