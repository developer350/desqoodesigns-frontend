import { create } from 'zustand';
import { projectsApi } from '../services/projectsApi';
import { stepFileCache } from '../services/stepFileCache';
import type { Dimensions3D, ScaleMode } from '../types/cad';
import type { Project, ProjectVersion } from '../types/project';

interface SaveVersionParams {
  projectId: string;
  filename: string;
  exportedBuffer: ArrayBuffer;
  checksumSha256: string;
  scaleMode: ScaleMode;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  targetDimensions: Dimensions3D;
  label?: string | null;
}

interface SaveNewProjectParams {
  name: string;
  description?: string | null;
  originalFilename: string;
  originalSizeBytes: number;
  originalBbox: Dimensions3D;
  cacheKey: string;
  /** Optional exported version if the model was already modified before initial save */
  modifiedVersion?: Omit<SaveVersionParams, 'projectId'>;
}

interface ProjectsState {
  projects: Project[];
  total: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
  activeProject: Project | null;
  versions: ProjectVersion[];
  versionsLoading: boolean;

  fetchProjects: () => Promise<void>;
  selectProject: (project: Project | null) => void;
  fetchProjectVersions: (projectId: string) => Promise<ProjectVersion[]>;
  saveNewProject: (params: SaveNewProjectParams) => Promise<Project>;
  saveNewVersion: (params: SaveVersionParams) => Promise<ProjectVersion>;
  renameProject: (projectId: string, name: string) => Promise<Project>;
  deleteProject: (projectId: string) => Promise<void>;
  clearError: () => void;
  reset: () => void;
}

export const useProjectsStore = create<ProjectsState>((set, get) => ({
  projects: [],
  total: 0,
  loading: false,
  saving: false,
  error: null,
  activeProject: null,
  versions: [],
  versionsLoading: false,

  fetchProjects: async () => {
    set({ loading: true, error: null });
    try {
      const res = await projectsApi.listProjects(50, 0);
      set({ projects: res.items, total: res.total, loading: false });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load projects',
      });
    }
  },

  selectProject: (project) => {
    set({ activeProject: project, versions: [] });
  },

  fetchProjectVersions: async (projectId) => {
    set({ versionsLoading: true });
    try {
      const res = await projectsApi.listVersions(projectId);
      set({ versions: res.items, versionsLoading: false });
      return res.items;
    } catch (err) {
      set({
        versionsLoading: false,
        error: err instanceof Error ? err.message : 'Failed to load project versions',
      });
      return [];
    }
  },

  saveNewProject: async (params) => {
    set({ saving: true, error: null });
    try {
      const cached = stepFileCache.get(params.cacheKey);
      if (!cached) {
        throw new Error(
          'Original STEP file buffer is no longer in memory. Please re-import the STEP file to create a new project.',
        );
      }

      const { project, upload } = await projectsApi.createProject({
        name: params.name,
        description: params.description ?? null,
        originalFilename: params.originalFilename,
        originalSizeBytes: params.originalSizeBytes,
        bbox: {
          xMm: params.originalBbox.length,
          yMm: params.originalBbox.depth,
          zMm: params.originalBbox.height,
        },
      });

      await projectsApi.uploadToSignedUrl(upload.signedUrl, cached.buffer);

      let updatedProject = project;
      if (params.modifiedVersion) {
        await get().saveNewVersion({
          ...params.modifiedVersion,
          projectId: project.id,
        });
        const refreshed = await projectsApi.getProject(project.id);
        updatedProject = refreshed.project;
      }

      set((state) => ({
        projects: [updatedProject, ...state.projects.filter((p) => p.id !== updatedProject.id)],
        total: state.total + 1,
        activeProject: updatedProject,
        saving: false,
      }));

      return updatedProject;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save project';
      set({ saving: false, error: message });
      throw err;
    }
  },

  saveNewVersion: async (params) => {
    set({ saving: true, error: null });
    try {
      const allocation = await projectsApi.createVersion(params.projectId, {
        filename: params.filename,
      });

      await projectsApi.uploadToSignedUrl(allocation.upload.signedUrl, params.exportedBuffer);

      const { version } = await projectsApi.confirmUpload(params.projectId, {
        versionNumber: allocation.versionNumber,
        storagePath: allocation.storagePath,
        sizeBytes: params.exportedBuffer.byteLength,
        label: params.label ?? null,
        scaleMode: params.scaleMode,
        scaleX: params.scaleX,
        scaleY: params.scaleY,
        scaleZ: params.scaleZ,
        targetXMm: params.targetDimensions.length,
        targetYMm: params.targetDimensions.depth,
        targetZMm: params.targetDimensions.height,
        brepValid: true,
        checksumSha256: params.checksumSha256,
      });

      const refreshed = await projectsApi.getProject(params.projectId).catch(() => null);
      const nextProject = refreshed?.project ?? get().activeProject;

      set((state) => ({
        versions: [version, ...state.versions],
        activeProject: nextProject && nextProject.id === params.projectId ? nextProject : state.activeProject,
        projects: nextProject
          ? state.projects.map((p) => (p.id === nextProject.id ? nextProject : p))
          : state.projects,
        saving: false,
      }));

      return version;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save project version';
      set({ saving: false, error: message });
      throw err;
    }
  },

  renameProject: async (projectId, name) => {
    set({ error: null });
    const { project } = await projectsApi.renameProject(projectId, name);
    set((state) => ({
      projects: state.projects.map((p) => (p.id === projectId ? project : p)),
      activeProject: state.activeProject?.id === projectId ? project : state.activeProject,
    }));
    return project;
  },

  deleteProject: async (projectId) => {
    set({ error: null });
    await projectsApi.deleteProject(projectId);
    set((state) => ({
      projects: state.projects.filter((p) => p.id !== projectId),
      total: Math.max(0, state.total - 1),
      activeProject: state.activeProject?.id === projectId ? null : state.activeProject,
      versions: state.activeProject?.id === projectId ? [] : state.versions,
    }));
  },

  clearError: () => set({ error: null }),

  reset: () =>
    set({
      projects: [],
      total: 0,
      loading: false,
      saving: false,
      error: null,
      activeProject: null,
      versions: [],
      versionsLoading: false,
    }),
}));
