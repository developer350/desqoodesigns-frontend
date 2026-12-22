export type CadUnit = 'mm' | 'cm' | 'm' | 'in';

export type ScaleMode = 'uniform' | 'non_uniform';

export type AnchorMode = 'center' | 'min_z_center' | 'origin';

export interface Dimensions3D {
  /** X-axis dimension in millimeters */
  length: number;
  /** Y-axis dimension in millimeters */
  depth: number;
  /** Z-axis dimension in millimeters */
  height: number;
}

export interface BoundingBox3D {
  min: [number, number, number];
  max: [number, number, number];
  dimensions: Dimensions3D;
  center: [number, number, number];
}

export interface CadTopologyMetrics {
  faces: number;
  edges: number;
  solids: number;
  shells: number;
  volumeMm3: number | null;
  triangleCount: number;
  vertexCount: number;
}

export interface BrepValidationResult {
  brepValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface MeshPayload {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  edgePositions: Float32Array;
}

export interface CadModelResult {
  mesh: MeshPayload;
  bbox: BoundingBox3D;
  topology: CadTopologyMetrics;
  validation: BrepValidationResult;
  isModified: boolean;
}
