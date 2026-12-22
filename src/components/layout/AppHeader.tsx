import { Box, FolderKanban, LogIn, LogOut, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useCadStore } from '../../store/useCadStore';
import { useProjectsStore } from '../../store/useProjectsStore';
import type { CadUnit } from '../../types/cad';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export type ActiveView = 'workspace' | 'projects';

export interface AppHeaderProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onOpenAuthModal?: () => void;
}

const DISPLAY_UNITS: CadUnit[] = ['mm', 'cm', 'in'];

export function AppHeader({ activeView, onChangeView, onOpenAuthModal }: AppHeaderProps) {
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const updatePreferredUnit = useAuthStore((s) => s.updatePreferredUnit);

  const activeProject = useProjectsStore((s) => s.activeProject);

  const hasModel = useCadStore((s) => s.hasModel);
  const filename = useCadStore((s) => s.filename);
  const hasUnsavedChanges = useCadStore((s) => s.hasUnsavedChanges);
  const previewDirty = useCadStore((s) => s.preview.isDirty);
  const displayUnit = useCadStore((s) => s.displayUnit);
  const setDisplayUnit = useCadStore((s) => s.setDisplayUnit);

  const handleUnitChange = (unit: CadUnit) => {
    setDisplayUnit(unit);
    if (user) {
      void updatePreferredUnit(unit);
    }
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/95 px-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400">
            <Box className="h-4 w-4" />
          </div>
          <div className="hidden sm:block">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold tracking-tight text-slate-100">
                Desqoo CAD Studio
              </span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 border border-slate-700">
                LITE
              </span>
            </div>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2 border-l border-slate-800 pl-3 min-w-0">
          <span className="truncate max-w-[200px] text-xs font-medium text-slate-300">
            {activeProject?.name ?? filename ?? 'No Model Loaded'}
          </span>
          {hasModel && (
            <Badge variant={hasUnsavedChanges || previewDirty ? 'warning' : 'success'}>
              {hasUnsavedChanges || previewDirty ? 'Unsaved' : 'Saved'}
            </Badge>
          )}
        </div>
      </div>

      <nav aria-label="Primary" className="flex items-center gap-1 rounded-lg bg-slate-950/80 p-1 border border-slate-800">
        <button
          type="button"
          aria-current={activeView === 'workspace' ? 'page' : undefined}
          onClick={() => onChangeView('workspace')}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
            activeView === 'workspace'
              ? 'bg-slate-800 text-sky-300 shadow-xs'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Workspace</span>
        </button>
        <button
          type="button"
          aria-current={activeView === 'projects' ? 'page' : undefined}
          onClick={() => onChangeView('projects')}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
            activeView === 'projects'
              ? 'bg-slate-800 text-sky-300 shadow-xs'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <FolderKanban className="h-3.5 w-3.5" />
          <span>Saved Projects</span>
        </button>
      </nav>

      <div className="flex items-center gap-3">
        <div
          className="hidden sm:flex items-center rounded-md border border-slate-800 bg-slate-950/70 p-0.5"
          role="group"
          aria-label="Display unit"
        >
          {DISPLAY_UNITS.map((unit) => (
            <button
              key={unit}
              type="button"
              aria-pressed={displayUnit === unit}
              onClick={() => handleUnitChange(unit)}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                displayUnit === unit
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {unit}
            </button>
          ))}
        </div>

        {user ? (
          <>
            <span className="hidden lg:inline-block max-w-[180px] truncate text-xs text-slate-400">
              {user.email ?? ''}
            </span>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => void signOut()}
              icon={<LogOut className="h-3.5 w-3.5" />}
              aria-label="Sign out"
            >
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenAuthModal}
            icon={<LogIn className="h-3.5 w-3.5" />}
            aria-label="Sign in"
          >
            <span>Sign In</span>
          </Button>
        )}
      </div>
    </header>
  );
}
