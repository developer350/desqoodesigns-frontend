import { useCallback, useState } from 'react';
import { AppHeader, type ActiveView } from './components/layout/AppHeader';
import { StudioShell } from './components/layout/StudioShell';
import { ToastContainer } from './components/ui/Toast';
import { CadViewport } from './components/viewport/CadViewport';
import { AuthGuard } from './features/auth/AuthGuard';
import { AuthModal } from './features/auth/AuthModal';
import { StepFileImporter } from './features/importer/StepFileImporter';
import { DimensionsPanel } from './features/inspector/DimensionsPanel';
import { ModelInfoCard } from './features/inspector/ModelInfoCard';
import { RecentProjectsList } from './features/projects/RecentProjectsList';
import { SavedProjectsPage } from './features/projects/SavedProjectsPage';

export function App() {
  const [activeView, setActiveView] = useState<ActiveView>('workspace');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const openAuthModal = useCallback((notice?: string) => {
    setAuthNotice(notice ?? null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthNotice(null);
  }, []);

  return (
    <AuthGuard>
      <div className="flex h-screen flex-col bg-slate-950 text-slate-100 overflow-hidden">
        <AppHeader
          activeView={activeView}
          onChangeView={setActiveView}
          onOpenAuthModal={() => openAuthModal()}
        />

        {activeView === 'workspace' ? (
          <StudioShell
            leftPanel={
              <>
                <StepFileImporter />
                <RecentProjectsList
                  onViewAll={() => setActiveView('projects')}
                  onSignIn={() => openAuthModal()}
                />
              </>
            }
            viewport={<CadViewport />}
            rightPanel={
              <>
                <ModelInfoCard />
                <DimensionsPanel onRequireAuth={(msg) => openAuthModal(msg)} />
              </>
            }
          />
        ) : (
          <SavedProjectsPage
            onOpenInWorkspace={() => setActiveView('workspace')}
            onSignIn={() => openAuthModal()}
          />
        )}

        <AuthModal open={authModalOpen} onClose={closeAuthModal} notice={authNotice} />
        <ToastContainer />
      </div>
    </AuthGuard>
  );
}

export default App;
