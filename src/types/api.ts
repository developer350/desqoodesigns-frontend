import type { CadUnit, ScaleMode } from './cad';
import type { Profile, Project, ProjectVersion } from './project';

export interface AuthUser {
  id: string;
  email: string | null;
}

export interface AuthSignUpResponse {
  accessToken: string | null;
  needsConfirmation: boolean;
  user: AuthUser | null;
  profile: Profile | null;
}

export interface AuthSignInResponse {
  accessToken: string;
  user: AuthUser;
  profile: Profile;
}

export interface AuthMeResponse {
  user: AuthUser;
  profile: Profile;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface SignedUploadResult {
  signedUrl: string;
  token: string;
  path: string;
}

export interface BboxDto {
  xMm: number;
  yMm: number;
  zMm: number;
}

export interface UpdateProfileRequest {
  fullName?: string | null;
  avatarUrl?: string | null;
  preferredUnit?: CadUnit;
}

export interface ProfileResponse {
  profile: Profile;
}

export interface ListProjectsResponse {
  items: Project[];
  total: number;
}

export interface CreateProjectRequest {
  name: string;
  description?: string | null;
  originalFilename: string;
  originalSizeBytes: number;
  bbox?: BboxDto;
}

export interface CreateProjectResponse {
  project: Project;
  upload: SignedUploadResult;
}

export interface GetProjectResponse {
  project: Project;
}

export interface UpdateProjectRequest {
  name?: string;
  description?: string | null;
  bbox?: BboxDto;
}

export interface UpdateProjectResponse {
  project: Project;
}

export interface DownloadUrlResponse {
  downloadUrl: string;
  storagePath: string;
  filename: string;
}

export interface ListVersionsResponse {
  items: ProjectVersion[];
}

export interface AllocateVersionRequest {
  filename?: string;
}

export interface AllocateVersionResponse {
  versionNumber: number;
  storagePath: string;
  upload: SignedUploadResult;
}

export interface ConfirmVersionRequest {
  versionNumber: number;
  storagePath: string;
  sizeBytes: number;
  label?: string | null;
  scaleMode: ScaleMode;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  targetXMm: number;
  targetYMm: number;
  targetZMm: number;
  brepValid: true;
  checksumSha256?: string | null;
}

export interface ConfirmVersionResponse {
  version: ProjectVersion;
}
