import type { CadUnit, ScaleMode } from './cad';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  preferred_unit: CadUnit;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  original_filename: string;
  original_storage_path: string;
  original_size_bytes: number;
  original_bbox_x_mm: number | null;
  original_bbox_y_mm: number | null;
  original_bbox_z_mm: number | null;
  current_version_id: string | null;
  version_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectVersion {
  id: string;
  project_id: string;
  owner_id: string;
  version_number: number;
  label: string | null;
  storage_path: string;
  size_bytes: number;
  scale_mode: ScaleMode;
  scale_x: number;
  scale_y: number;
  scale_z: number;
  target_x_mm: number;
  target_y_mm: number;
  target_z_mm: number;
  brep_valid: boolean;
  checksum_sha256: string | null;
  created_at: string;
}
