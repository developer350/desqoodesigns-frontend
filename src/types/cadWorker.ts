import type {
  AnchorMode,
  BoundingBox3D,
  BrepValidationResult,
  CadTopologyMetrics,
  Dimensions3D,
  MeshPayload,
  ScaleMode,
} from './cad';

export type CadWorkerRequest =
  | {
      id: string;
      type: 'INIT';
    }
  | {
      id: string;
      type: 'IMPORT_STEP';
      payload: {
        buffer: ArrayBuffer;
        filename: string;
      };
    }
  | {
      id: string;
      type: 'APPLY_TRANSFORM';
      payload: {
        scaleMode: ScaleMode;
        scaleX: number;
        scaleY: number;
        scaleZ: number;
        anchor: AnchorMode;
      };
    }
  | {
      id: string;
      type: 'RESET_TO_ORIGINAL';
    }
  | {
      id: string;
      type: 'EXPORT_STEP';
      payload: {
        filename: string;
      };
    }
  | {
      id: string;
      type: 'DISPOSE';
    };

export interface CadWorkerSuccessMap {
  INIT: {
    initialized: true;
    engineVersion: string;
  };
  IMPORT_STEP: {
    filename: string;
    mesh: MeshPayload;
    bbox: BoundingBox3D;
    originalDimensions: Dimensions3D;
    topology: CadTopologyMetrics;
    validation: BrepValidationResult;
  };
  APPLY_TRANSFORM: {
    mesh: MeshPayload;
    bbox: BoundingBox3D;
    topology: CadTopologyMetrics;
    validation: BrepValidationResult;
    appliedScale: {
      scaleMode: ScaleMode;
      scaleX: number;
      scaleY: number;
      scaleZ: number;
      anchor: AnchorMode;
    };
  };
  RESET_TO_ORIGINAL: {
    mesh: MeshPayload;
    bbox: BoundingBox3D;
    topology: CadTopologyMetrics;
    validation: BrepValidationResult;
  };
  EXPORT_STEP: {
    filename: string;
    buffer: ArrayBuffer;
    sizeBytes: number;
    checksumSha256: string;
  };
  DISPOSE: {
    disposed: true;
  };
}

export type CadWorkerResponse =
  | {
      id: string;
      ok: true;
      type: keyof CadWorkerSuccessMap;
      data: CadWorkerSuccessMap[keyof CadWorkerSuccessMap];
    }
  | {
      id: string;
      ok: false;
      type: CadWorkerRequest['type'];
      error: {
        code: string;
        message: string;
        details?: unknown;
      };
    }
  | {
      id: string;
      type: 'PROGRESS';
      stage: string;
      percent: number;
    };
