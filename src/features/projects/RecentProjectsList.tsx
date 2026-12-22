import { useEffect, useState } from 'react';
import { Clock, FolderOpen, LogIn, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { toast } from '../../components/ui/Toast';
import { resolveApiUrl } from '../../services/apiClient';
import { projectsApi } from '../../services/projectsApi';
import { useAuthStore } from '../../store/useAuthStore';
import { useCadStore } from '../../store/useCadStore';
import { useProjectsStore } from '../../store/useProjectsStore';
import type { Project } from '../../types/project';
import { validateStepBuffer } from '../../utils/validation';

export interface RecentProjectsListProps {
  onViewAll?: () => void;
  onSignIn?: () => void;
}

export function RecentProjectsList({ onViewAll, onSignIn }: RecentProjectsListProps) {
  const user = useAuthStore((s) => s.user);
  const projects = useProjectsStore((s) => s.projects);
  const loading = useProjectsStore((s) => s.loading);
  const activeProject = useProjectsStore((s) => s.activeProject);
  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const selectProject = useProjectsStore((s) => s.selectProject);
  const importStepBuffer = useCadStore((s) => s.importStepBuffer);

  const [openingId, setOpeningId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      void fetchProjects();
    }
  }, [user, fetchProjects]);

  const handleOpenProject = async (project: Project) => {
    setOpeningId(project.id);
    try {
      const dl = project.current_version_id
        ? await projectsApi.getVersionDownloadUrl(project.id, project.current_version_id)
        : await projectsApi.getOriginalDownloadUrl(project.id);

      const response = await fetch(resolveApiUrl(dl.downloadUrl));
      if (!response.ok) {
        throw new Error(`Download failed (${response.status})`);
      }
      const buffer = await response.arrayBuffer();
      const bufferCheck = validateStepBuffer(buffer);
      if (!bufferCheck.valid) {
        throw new Error(bufferCheck.error ?? 'Invalid STEP file.');
      }
      selectProject(project);
      await importStepBuffer(buffer, dl.filename, buffer.byteLength);
      toast.success('Project opened', `Loaded "${project.name}" into workspace.`);
    } catch (err) {
      toast.error(
        'Open failed',
        err instanceof Error ? err.message : 'Could not open saved project.',
      );
    } finally {
      setOpeningId(null);
    }
  };

  const recent = projects.slice(0, 6);

  return (
    <section aria-label="Recent Projects" className="p-3 flex-1 flex flex-col min-h-0">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Recent Projects
        </h2>
        <div className="flex items-center gap-1">
          {user && (
            <button
              type="button"
              onClick={() => void fetchProjects()}
              title="Refresh projects"
              aria-label="Refresh projects"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          {user && onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              View All
            </button>
          )}
        </div>
      </div>

      {!user ? (
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2.5">
          <p className="text-xs text-slate-400">
            Sign in to view and sync cloud projects
          </p>
          {onSignIn && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={onSignIn}
              icon={<LogIn className="h-3.5 w-3.5" />}
            >
              Sign In
            </Button>
          )}
        </div>
      ) : loading && projects.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <Spinner size="sm" className="text-sky-400" />
        </div>
      ) : recent.length === 0 ? (
        <p className="py-4 text-xs text-slate-400">
          No saved cloud projects yet. Import a STEP file and click Save Project.
        </p>
      ) : (
        <ul className="space-y-1.5 overflow-y-auto">
          {recent.map((project) => {
            const isActive = activeProject?.id === project.id;
            const isOpening = openingId === project.id;
            return (
              <li key={project.id}>
                <button
                  type="button"
                  disabled={isOpening}
                  onClick={() => void handleOpenProject(project)}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'border-sky-500/40 bg-sky-500/10'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-slate-200">
                      {project.name}
                    </span>
                    {isOpening ? (
                      <Spinner size="sm" className="text-sky-400 shrink-0" />
                    ) : (
                      <FolderOpen className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                    <span className="truncate max-w-[140px]">{project.original_filename}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      <Clock className="h-2.5 w-2.5" />
                      v{project.version_count}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
