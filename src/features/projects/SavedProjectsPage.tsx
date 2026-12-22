import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  FolderOpen,
  History,
  LogIn,
  Search,
  Trash2,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { toast } from '../../components/ui/Toast';
import { resolveApiUrl } from '../../services/apiClient';
import { projectsApi } from '../../services/projectsApi';
import { useAuthStore } from '../../store/useAuthStore';
import { useCadStore } from '../../store/useCadStore';
import { useProjectsStore } from '../../store/useProjectsStore';
import type { Project, ProjectVersion } from '../../types/project';
import { formatBytes, formatDimension, formatScaleFactor } from '../../utils/units';
import { validateStepBuffer } from '../../utils/validation';

export interface SavedProjectsPageProps {
  onOpenInWorkspace: () => void;
  onSignIn?: () => void;
}

export function SavedProjectsPage({ onOpenInWorkspace, onSignIn }: SavedProjectsPageProps) {
  const user = useAuthStore((s) => s.user);
  const projects = useProjectsStore((s) => s.projects);
  const loading = useProjectsStore((s) => s.loading);
  const versions = useProjectsStore((s) => s.versions);
  const versionsLoading = useProjectsStore((s) => s.versionsLoading);

  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const selectProject = useProjectsStore((s) => s.selectProject);
  const fetchProjectVersions = useProjectsStore((s) => s.fetchProjectVersions);
  const renameProject = useProjectsStore((s) => s.renameProject);
  const deleteProject = useProjectsStore((s) => s.deleteProject);

  const displayUnit = useCadStore((s) => s.displayUnit);
  const importStepBuffer = useCadStore((s) => s.importStepBuffer);

  const [search, setSearch] = useState('');
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [renameTarget, setRenameTarget] = useState<Project | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);

  const [historyProject, setHistoryProject] = useState<Project | null>(null);

  useEffect(() => {
    if (user) {
      void fetchProjects();
    }
  }, [user, fetchProjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.original_filename.toLowerCase().includes(q),
    );
  }, [projects, search]);

  const openProjectOrVersion = async (project: Project, version?: ProjectVersion) => {
    setOpeningId(project.id);
    try {
      const dl = version
        ? await projectsApi.getVersionDownloadUrl(project.id, version.id)
        : project.current_version_id
          ? await projectsApi.getVersionDownloadUrl(project.id, project.current_version_id)
          : await projectsApi.getOriginalDownloadUrl(project.id);

      const res = await fetch(resolveApiUrl(dl.downloadUrl));
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const buffer = await res.arrayBuffer();
      const bufferCheck = validateStepBuffer(buffer);
      if (!bufferCheck.valid) {
        throw new Error(bufferCheck.error ?? 'Invalid STEP file.');
      }

      selectProject(project);
      await importStepBuffer(buffer, dl.filename, buffer.byteLength);
      toast.success('Opened in workspace', `"${project.name}" is ready.`);
      onOpenInWorkspace();
    } catch (err) {
      toast.error(
        'Failed to open project',
        err instanceof Error ? err.message : 'Unable to download STEP file',
      );
    } finally {
      setOpeningId(null);
    }
  };

  const handleDownloadVersion = async (project: Project, version: ProjectVersion) => {
    try {
      const dl = await projectsApi.getVersionDownloadUrl(project.id, version.id);
      const link = document.createElement('a');
      link.href = resolveApiUrl(dl.downloadUrl);
      link.download = dl.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      toast.error(
        'Download failed',
        err instanceof Error ? err.message : 'Unable to get download URL',
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProject(deleteTarget.id);
      toast.success('Project deleted', `"${deleteTarget.name}" was removed.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error('Delete failed', err instanceof Error ? err.message : 'Could not delete project');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmRename = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    setRenaming(true);
    try {
      await renameProject(renameTarget.id, renameValue.trim());
      toast.success('Project renamed', `Updated name to "${renameValue.trim()}".`);
      setRenameTarget(null);
    } catch (err) {
      toast.error('Rename failed', err instanceof Error ? err.message : 'Could not rename project');
    } finally {
      setRenaming(false);
    }
  };

  const openHistory = (project: Project) => {
    setHistoryProject(project);
    void fetchProjectVersions(project.id);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-950 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-semibold text-slate-100">Saved CAD Projects</h1>
            <p className="text-xs text-slate-400">
              Cloud-backed STEP originals, verified B-Rep dimensions, and version history.
            </p>
          </div>
          {user && (
            <div className="w-full sm:w-72">
              <Input
                aria-label="Search saved projects or filenames"
                placeholder="Search projects or filenames…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                rightAdornment={<Search className="h-4 w-4 text-slate-400" />}
              />
            </div>
          )}
        </div>

        {!user ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-200">
              Sign in to view and sync cloud projects
            </p>
            <p className="text-xs text-slate-400">
              Your local CAD workspace works without an account. Sign in to save and access cloud STEP versions.
            </p>
            {onSignIn && (
              <div className="pt-1 flex justify-center">
                <Button
                  variant="primary"
                  size="md"
                  onClick={onSignIn}
                  icon={<LogIn className="h-4 w-4" />}
                >
                  Sign In
                </Button>
              </div>
            )}
          </div>
        ) : loading && projects.length === 0 ? (
          <div className="flex items-center justify-center py-20">
            <Spinner size="lg" className="text-sky-400" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-10 text-center">
            <p className="text-sm font-medium text-slate-300">No matching projects found</p>
            <p className="mt-1 text-xs text-slate-400">
              Import a STEP file in the Workspace and save it to build your cloud library.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-900 text-slate-400 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Project</th>
                    <th className="px-4 py-3 font-semibold">Original File</th>
                    <th className="px-4 py-3 font-semibold">Original B-Box</th>
                    <th className="px-4 py-3 font-semibold">Versions</th>
                    <th className="px-4 py-3 font-semibold">Updated</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filtered.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-900/90 transition-colors">
                      <td className="px-4 py-3 font-medium text-slate-100">{p.name}</td>
                      <td className="px-4 py-3 text-slate-300">
                        <div>{p.original_filename}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {formatBytes(p.original_size_bytes)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-300 tabular-nums">
                        {p.original_bbox_x_mm && p.original_bbox_y_mm && p.original_bbox_z_mm
                          ? `${formatDimension(p.original_bbox_x_mm, displayUnit)} × ${formatDimension(
                              p.original_bbox_y_mm,
                              displayUnit,
                            )} × ${formatDimension(p.original_bbox_z_mm, displayUnit)}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.version_count > 0 ? 'info' : 'neutral'}>
                          {p.version_count} {p.version_count === 1 ? 'version' : 'versions'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-400 tabular-nums">
                        {new Date(p.updated_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="primary"
                            size="sm"
                            loading={openingId === p.id}
                            onClick={() => void openProjectOrVersion(p)}
                            icon={<FolderOpen className="h-3.5 w-3.5" />}
                          >
                            Open
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openHistory(p)}
                            icon={<History className="h-3.5 w-3.5" />}
                            aria-label={`Version history for ${p.name}`}
                          >
                            History
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setRenameTarget(p);
                              setRenameValue(p.name);
                            }}
                            aria-label={`Rename ${p.name}`}
                            icon={<Edit3 className="h-3.5 w-3.5" />}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteTarget(p)}
                            aria-label={`Delete ${p.name}`}
                            className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                            icon={<Trash2 className="h-3.5 w-3.5" />}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="grid gap-3 md:hidden">
              {filtered.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">{p.name}</h3>
                      <p className="text-xs text-slate-400">
                        {p.original_filename} • {formatBytes(p.original_size_bytes)}
                      </p>
                    </div>
                    <Badge variant={p.version_count > 0 ? 'info' : 'neutral'}>
                      v{p.version_count}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={openingId === p.id}
                      onClick={() => void openProjectOrVersion(p)}
                      icon={<FolderOpen className="h-3.5 w-3.5" />}
                    >
                      Open in Workspace
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openHistory(p)}
                      icon={<History className="h-3.5 w-3.5" />}
                    >
                      History
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setRenameTarget(p);
                        setRenameValue(p.name);
                      }}
                      aria-label={`Rename ${p.name}`}
                      icon={<Edit3 className="h-3.5 w-3.5" />}
                    >
                      Rename
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(p)}
                      className="text-rose-400"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        role="alertdialog"
        title="Delete Project?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}" and all ${deleteTarget.version_count} version(s)? This cannot be undone.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              Delete Project
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-300">
          All STEP files stored in cloud storage for this project will be permanently removed.
        </p>
      </Modal>

      {/* Rename Modal */}
      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Project"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={renaming}
              onClick={() => void handleConfirmRename()}
            >
              Save Name
            </Button>
          </>
        }
      >
        <Input
          label="Project Name"
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          required
        />
      </Modal>

      {/* Version History Modal */}
      <Modal
        open={Boolean(historyProject)}
        onClose={() => setHistoryProject(null)}
        title={historyProject ? `Version History — ${historyProject.name}` : 'Version History'}
        maxWidthClass="max-w-2xl"
      >
        {versionsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Spinner size="md" className="text-sky-400" />
          </div>
        ) : versions.length === 0 ? (
          <p className="py-4 text-xs text-slate-400">
            No modified versions committed yet. Open the project in the Workspace to resize and
            save a new version.
          </p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {versions.map((v) => (
              <div
                key={v.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="info">v{v.version_number}</Badge>
                    <span className="text-xs font-medium text-slate-100">
                      {v.label ?? 'Resized B-Rep'}
                    </span>
                    <Badge variant={v.brep_valid ? 'success' : 'danger'}>
                      {v.brep_valid ? 'Valid B-Rep' : 'Invalid'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {formatDimension(v.target_x_mm, displayUnit)} ×{' '}
                    {formatDimension(v.target_y_mm, displayUnit)} ×{' '}
                    {formatDimension(v.target_z_mm, displayUnit)} • Scale (
                    {formatScaleFactor(v.scale_x)}, {formatScaleFactor(v.scale_y)},{' '}
                    {formatScaleFactor(v.scale_z)}) • {formatBytes(v.size_bytes)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {historyProject && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setHistoryProject(null);
                          void openProjectOrVersion(historyProject, v);
                        }}
                        icon={<FolderOpen className="h-3.5 w-3.5" />}
                      >
                        Load
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDownloadVersion(historyProject, v)}
                        icon={<Download className="h-3.5 w-3.5" />}
                        aria-label={`Download v${v.version_number}`}
                      />
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
