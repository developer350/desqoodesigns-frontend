import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import type { AuthUser } from '../src/services/authApi';
import { AuthGuard } from '../src/features/auth/AuthGuard';
import { AuthModal } from '../src/features/auth/AuthModal';
import { AppHeader } from '../src/components/layout/AppHeader';
import { RecentProjectsList } from '../src/features/projects/RecentProjectsList';
import { SavedProjectsPage } from '../src/features/projects/SavedProjectsPage';
import { DimensionsPanel } from '../src/features/inspector/DimensionsPanel';
import { useAuthStore } from '../src/store/useAuthStore';
import { useCadStore } from '../src/store/useCadStore';
import { useProjectsStore } from '../src/store/useProjectsStore';

vi.mock('../src/components/viewport/CadViewport', () => ({
  CadViewport: () => <div data-testid="mock-cad-viewport">3D Viewport</div>,
}));

import { App } from '../src/App';

describe('Optional authentication (no login wall)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      profile: null,
      loading: false,
      initialized: true,
      error: null,
      initialize: vi.fn().mockResolvedValue(() => {}),
    });
    useCadStore.getState().clearModel();
    useProjectsStore.getState().reset();
  });

  it('AuthGuard renders children immediately when user is null and even before initialized', () => {
    useAuthStore.setState({ initialized: false, user: null });
    render(
      <AuthGuard>
        <div data-testid="workspace-child">CAD Workspace</div>
      </AuthGuard>,
    );

    expect(screen.getByTestId('workspace-child')).toBeDefined();
    expect(screen.queryByText('Sign In to Studio')).toBeNull();
  });

  it('App renders CAD Workspace when user is null without a login wall', () => {
    render(<App />);

    expect(screen.getByText('Desqoo CAD Studio')).toBeDefined();
    expect(screen.getByTestId('mock-cad-viewport')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDefined();
    expect(screen.getByText('Sign in to view and sync cloud projects')).toBeDefined();
    expect(screen.queryByText('Sign In to Studio')).toBeNull();
  });

  it('App opens Sign In modal from header Sign In button and closes automatically on sign-in', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('dialog', { name: 'Sign in to Desqoo CAD Studio' })).toBeDefined();

    act(() => {
      useAuthStore.setState({
        user: { id: 'u-1', email: 'engineer@example.com' } as AuthUser,
      });
    });

    expect(screen.queryByRole('dialog', { name: 'Sign in to Desqoo CAD Studio' })).toBeNull();
  });

  it('RecentProjectsList does not call fetchProjects when unauthenticated and shows Sign In prompt', () => {
    const fetchProjects = vi.fn().mockResolvedValue(undefined);
    useProjectsStore.setState({ fetchProjects });
    const onSignIn = vi.fn();

    render(<RecentProjectsList onSignIn={onSignIn} />);

    expect(fetchProjects).not.toHaveBeenCalled();
    expect(screen.getByText('Sign in to view and sync cloud projects')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('SavedProjectsPage does not call fetchProjects when unauthenticated and shows Sign In prompt', () => {
    const fetchProjects = vi.fn().mockResolvedValue(undefined);
    useProjectsStore.setState({ fetchProjects });
    const onSignIn = vi.fn();

    render(<SavedProjectsPage onOpenInWorkspace={vi.fn()} onSignIn={onSignIn} />);

    expect(fetchProjects).not.toHaveBeenCalled();
    expect(screen.getByText('Sign in to view and sync cloud projects')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('DimensionsPanel allows Save Project when unauthenticated with a model and opens Sign In prompt', () => {
    useCadStore.setState({
      hasModel: true,
      filename: 'bracket.step',
      originalDimensions: { length: 100, depth: 50, height: 25 },
      currentDimensions: { length: 100, depth: 50, height: 25 },
      preview: {
        enabled: true,
        targetDimensions: { length: 100, depth: 50, height: 25 },
        scale: { x: 1, y: 1, z: 1 },
        isDirty: false,
      },
      validation: {
        brepValid: true,
        errors: [],
        warnings: [],
      },
      workerStatus: 'idle',
    });

    const onRequireAuth = vi.fn();
    render(<DimensionsPanel onRequireAuth={onRequireAuth} />);

    const saveBtn = screen.getByRole('button', { name: 'Save Project to Cloud' });
    expect((saveBtn as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(saveBtn);
    expect(onRequireAuth).toHaveBeenCalledWith('Sign in to save projects to Supabase.');
  });

  it('AppHeader shows Sign In when signed out and user email + Sign Out when signed in', () => {
    const { rerender } = render(
      <AppHeader activeView="workspace" onChangeView={vi.fn()} onOpenAuthModal={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();

    act(() => {
      useAuthStore.setState({
        user: { id: 'u-1', email: 'cad@desqoo.dev' } as AuthUser,
      });
    });
    rerender(
      <AppHeader activeView="workspace" onChangeView={vi.fn()} onOpenAuthModal={vi.fn()} />,
    );

    expect(screen.getByText('cad@desqoo.dev')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeDefined();
  });

  it('AuthModal displays optional notice message when provided', () => {
    render(
      <AuthModal
        open={true}
        onClose={vi.fn()}
        notice="Sign in to save projects to Supabase."
      />,
    );
    expect(screen.getByText('Sign in to save projects to Supabase.')).toBeDefined();
  });
});
