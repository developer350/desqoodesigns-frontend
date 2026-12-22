import type {
  AllocateVersionRequest,
  AllocateVersionResponse,
  ConfirmVersionRequest,
  ConfirmVersionResponse,
  CreateProjectRequest,
  CreateProjectResponse,
  DownloadUrlResponse,
  GetProjectResponse,
  ListProjectsResponse,
  ListVersionsResponse,
  ProfileResponse,
  UpdateProfileRequest,
  UpdateProjectRequest,
  UpdateProjectResponse,
} from '../types/api';
import { ApiError, apiRequest, resolveApiUrl } from './apiClient';

export const projectsApi = {
  getProfile(): Promise<ProfileResponse> {
    return apiRequest<ProfileResponse>('/api/v1/profile');
  },

  updateProfile(input: UpdateProfileRequest): Promise<ProfileResponse> {
    return apiRequest<ProfileResponse>('/api/v1/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  listProjects(limit = 50, offset = 0): Promise<ListProjectsResponse> {
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    return apiRequest<ListProjectsResponse>(`/api/v1/projects?${params.toString()}`);
  },

  getProject(projectId: string): Promise<GetProjectResponse> {
    return apiRequest<GetProjectResponse>(`/api/v1/projects/${encodeURIComponent(projectId)}`);
  },

  createProject(input: CreateProjectRequest): Promise<CreateProjectResponse> {
    return apiRequest<CreateProjectResponse>('/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  renameProject(projectId: string, name: string): Promise<UpdateProjectResponse> {
    const body: UpdateProjectRequest = { name };
    return apiRequest<UpdateProjectResponse>(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  updateProject(projectId: string, input: UpdateProjectRequest): Promise<UpdateProjectResponse> {
    return apiRequest<UpdateProjectResponse>(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteProject(projectId: string): Promise<void> {
    return apiRequest<void>(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    });
  },

  getOriginalDownloadUrl(projectId: string): Promise<DownloadUrlResponse> {
    return apiRequest<DownloadUrlResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/original-download-url`,
    );
  },

  listVersions(projectId: string): Promise<ListVersionsResponse> {
    return apiRequest<ListVersionsResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/versions`,
    );
  },

  createVersion(
    projectId: string,
    input: AllocateVersionRequest = {},
  ): Promise<AllocateVersionResponse> {
    return apiRequest<AllocateVersionResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/versions/allocate`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  confirmUpload(
    projectId: string,
    input: ConfirmVersionRequest,
  ): Promise<ConfirmVersionResponse> {
    return apiRequest<ConfirmVersionResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/versions/confirm`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  getVersionDownloadUrl(projectId: string, versionId: string): Promise<DownloadUrlResponse> {
    return apiRequest<DownloadUrlResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionId)}/download-url`,
    );
  },

  async uploadToSignedUrl(
    uploadUrl: string,
    data: ArrayBuffer | Blob,
    contentType = 'application/step',
  ): Promise<void> {
    const resolvedUrl = resolveApiUrl(uploadUrl);
    const response = await fetch(resolvedUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      body: data,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new ApiError(
        response.status,
        'STORAGE_UPLOAD_FAILED',
        errorText || `Signed upload failed with status ${response.status}`,
      );
    }
  },
};
