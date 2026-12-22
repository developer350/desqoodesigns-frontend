import { create } from 'zustand';
import { cadWorkerClient } from '../services/cadWorkerClient';
import { stepFileCache } from '../services/stepFileCache';
import type {
  AnchorMode,
  BoundingBox3D,
  BrepValidationResult,
  CadTopologyMetrics,
  CadUnit,
  Dimensions3D,
  MeshPayload,
  ScaleMode,
} from '../types/cad';
import { validateStepFile, validateTargetDimension } from '../utils/validation';

export type WorkerStatus = 'idle' | 'initializing' | 'processing' | 'error';

export interface PreviewTransformState {
  enabled: boolean;
  isDirty: boolean;
  targetDimensions: Dimensions3D;
  scale: {
    x: number;
    y: number;
    z: number;
  };
}

export interface CadState {
  hasModel: boolean;
  filename: string | null;
  fileSizeBytes: number;
  cacheKey: string | null;

  originalDimensions: Dimensions3D | null;
  currentDimensions: Dimensions3D | null;
  bbox: BoundingBox3D | null;
  topology: CadTopologyMetrics | null;
  validation: BrepValidationResult | null;
  mesh: MeshPayload | null;

  scaleMode: ScaleMode;
  anchor: AnchorMode;
  appliedScale: { x: number; y: number; z: number };
  preview: PreviewTransformState;

  isModified: boolean;
  hasUnsavedChanges: boolean;
  displayUnit: CadUnit;

  workerStatus: WorkerStatus;
  workerProgress: { stage: string; percent: number } | null;
  workerError: string | null;

  importStepFile: (file: File) => Promise<void>;
  importStepBuffer: (buffer: ArrayBuffer, filename: string, sizeBytes?: number) => Promise<void>;
  setTargetDimension: (axis: keyof Dimensions3D, valueMm: number) => void;
  setScaleMode: (mode: ScaleMode) => void;
  setAnchor: (anchor: AnchorMode) => void;
  setLivePreviewEnabled: (enabled: boolean) => void;
  applyChanges: () => Promise<boolean>;
  resetToOriginal: () => Promise<void>;
  exportStep: (filename: string) => Promise<{
    filename: string;
    buffer: ArrayBuffer;
    sizeBytes: number;
    checksumSha256: string;
  }>;
  setDisplayUnit: (unit: CadUnit) => void;
  markSaved: () => void;
  clearModel: () => void;
  clearWorkerError: () => void;
}

const DEFAULT_PREVIEW: PreviewTransformState = {
  enabled: true,
  isDirty: false,
  targetDimensions: { length: 0, depth: 0, height: 0 },
  scale: { x: 1, y: 1, z: 1 },
};

export function canExportStep(
  state: Pick<CadState, 'hasModel' | 'validation' | 'preview' | 'workerStatus'>,
): boolean {
  return (
    state.hasModel &&
    state.validation?.brepValid === true &&
    !state.preview.isDirty &&
    state.workerStatus !== 'processing' &&
    state.workerStatus !== 'initializing'
  );
}

function computeRelativeScale(
  target: Dimensions3D,
  current: Dimensions3D,
): { x: number; y: number; z: number } {
  return {
    x: current.length > 0 ? target.length / current.length : 1,
    y: current.depth > 0 ? target.depth / current.depth : 1,
    z: current.height > 0 ? target.height / current.height : 1,
  };
}

export const useCadStore = create<CadState>((set, get) => {
  cadWorkerClient.onProgress((stage, percent) => {
    set({ workerProgress: { stage, percent } });
  });

  return {
    hasModel: false,
    filename: null,
    fileSizeBytes: 0,
    cacheKey: null,

    originalDimensions: null,
    currentDimensions: null,
    bbox: null,
    topology: null,
    validation: null,
    mesh: null,

    scaleMode: 'non_uniform',
    anchor: 'center',
    appliedScale: { x: 1, y: 1, z: 1 },
    preview: DEFAULT_PREVIEW,

    isModified: false,
    hasUnsavedChanges: false,
    displayUnit: 'mm',

    workerStatus: 'idle',
    workerProgress: null,
    workerError: null,

    importStepFile: async (file) => {
      const check = await validateStepFile(file);
      if (!check.valid) {
        set({ workerStatus: 'error', workerError: check.error ?? 'Invalid STEP file.' });
        throw new Error(check.error ?? 'Invalid STEP file.');
      }

      const buffer = await file.arrayBuffer();
      await get().importStepBuffer(buffer, file.name, file.size);
    },

    importStepBuffer: async (buffer, filename, sizeBytes = buffer.byteLength) => {
      const cacheKey = `${filename}_${Date.now()}`;
      stepFileCache.set(cacheKey, { filename, sizeBytes, buffer });

      set({
        workerStatus: 'processing',
        workerProgress: { stage: 'Loading STEP geometry…', percent: 10 },
        workerError: null,
      });

      try {
        const result = await cadWorkerClient.importStep(buffer, filename);
        const dims = result.bbox.dimensions;

        set({
          hasModel: true,
          filename: result.filename,
          fileSizeBytes: sizeBytes,
          cacheKey,
          originalDimensions: result.originalDimensions,
          currentDimensions: dims,
          bbox: result.bbox,
          topology: result.topology,
          validation: result.validation,
          mesh: result.mesh,
          appliedScale: { x: 1, y: 1, z: 1 },
          preview: {
            enabled: get().preview.enabled,
            isDirty: false,
            targetDimensions: { ...dims },
            scale: { x: 1, y: 1, z: 1 },
          },
          isModified: false,
          hasUnsavedChanges: false,
          workerStatus: 'idle',
          workerProgress: null,
          workerError: null,
        });
      } catch (err) {
        stepFileCache.delete(cacheKey);
        const message = err instanceof Error ? err.message : 'Failed to import STEP file';
        set({
          workerStatus: 'error',
          workerProgress: null,
          workerError: message,
        });
        throw err;
      }
    },

    setTargetDimension: (axis, valueMm) => {
      const { originalDimensions, currentDimensions, scaleMode, preview } = get();
      if (!originalDimensions || !currentDimensions) return;
      if (!Number.isFinite(valueMm) || valueMm <= 0) return;

      const nextTarget: Dimensions3D = { ...preview.targetDimensions };

      if (scaleMode === 'uniform') {
        const baseAxisVal = originalDimensions[axis];
        if (baseAxisVal <= 0) return;
        const uniformRatio = valueMm / baseAxisVal;
        nextTarget.length = originalDimensions.length * uniformRatio;
        nextTarget.depth = originalDimensions.depth * uniformRatio;
        nextTarget.height = originalDimensions.height * uniformRatio;
      } else {
        nextTarget[axis] = valueMm;
      }

      const relScale = computeRelativeScale(nextTarget, currentDimensions);
      const isDirty =
        Math.abs(nextTarget.length - currentDimensions.length) > 1e-4 ||
        Math.abs(nextTarget.depth - currentDimensions.depth) > 1e-4 ||
        Math.abs(nextTarget.height - currentDimensions.height) > 1e-4;

      set({
        preview: {
          ...preview,
          isDirty,
          targetDimensions: nextTarget,
          scale: relScale,
        },
      });
    },

    setScaleMode: (mode) => {
      const { originalDimensions, currentDimensions, preview } = get();
      if (!originalDimensions || !currentDimensions) {
        set({ scaleMode: mode });
        return;
      }

      if (mode === 'uniform') {
        // Snap all axes to match length ratio when switching back to uniform
        const ratio =
          originalDimensions.length > 0
            ? preview.targetDimensions.length / originalDimensions.length
            : 1;
        const nextTarget: Dimensions3D = {
          length: originalDimensions.length * ratio,
          depth: originalDimensions.depth * ratio,
          height: originalDimensions.height * ratio,
        };
        const relScale = computeRelativeScale(nextTarget, currentDimensions);
        const isDirty =
          Math.abs(nextTarget.length - currentDimensions.length) > 1e-4 ||
          Math.abs(nextTarget.depth - currentDimensions.depth) > 1e-4 ||
          Math.abs(nextTarget.height - currentDimensions.height) > 1e-4;

        set({
          scaleMode: mode,
          preview: {
            ...preview,
            isDirty,
            targetDimensions: nextTarget,
            scale: relScale,
          },
        });
      } else {
        set({ scaleMode: mode });
      }
    },

    setAnchor: (anchor) => set({ anchor }),

    setLivePreviewEnabled: (enabled) =>
      set((state) => ({
        preview: { ...state.preview, enabled },
      })),

    applyChanges: async () => {
      const { originalDimensions, preview, scaleMode, anchor } = get();
      if (!originalDimensions) return false;

      const checkX = validateTargetDimension(preview.targetDimensions.length, originalDimensions.length);
      const checkY = validateTargetDimension(preview.targetDimensions.depth, originalDimensions.depth);
      const checkZ = validateTargetDimension(preview.targetDimensions.height, originalDimensions.height);

      if (!checkX.valid || !checkY.valid || !checkZ.valid) {
        const msg = checkX.error ?? checkY.error ?? checkZ.error ?? 'Invalid scale factor.';
        set({ workerError: msg });
        return false;
      }

      set({
        workerStatus: 'processing',
        workerProgress: { stage: 'Applying B-Rep transformation…', percent: 15 },
        workerError: null,
      });

      try {
        const result = await cadWorkerClient.applyTransform({
          scaleMode,
          scaleX: checkX.scale,
          scaleY: checkY.scale,
          scaleZ: checkZ.scale,
          anchor,
        });

        const dims = result.bbox.dimensions;
        if (!result.validation.brepValid && result.validation.errors.length > 0) {
          set({
            validation: result.validation,
            mesh: result.mesh,
            bbox: result.bbox,
            topology: result.topology,
            currentDimensions: dims,
            workerStatus: 'idle',
            workerProgress: null,
            workerError:
              result.validation.errors[0] ??
              'B-Rep validation failed. Restored last valid geometry.',
          });
          return false;
        }

        const isModified =
          Math.abs(checkX.scale - 1) > 1e-5 ||
          Math.abs(checkY.scale - 1) > 1e-5 ||
          Math.abs(checkZ.scale - 1) > 1e-5;

        set({
          mesh: result.mesh,
          bbox: result.bbox,
          topology: result.topology,
          validation: result.validation,
          currentDimensions: dims,
          appliedScale: { x: checkX.scale, y: checkY.scale, z: checkZ.scale },
          preview: {
            enabled: preview.enabled,
            isDirty: false,
            targetDimensions: { ...dims },
            scale: { x: 1, y: 1, z: 1 },
          },
          isModified,
          hasUnsavedChanges: isModified,
          workerStatus: 'idle',
          workerProgress: null,
          workerError: null,
        });

        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to apply CAD transform';
        set({
          workerStatus: 'error',
          workerProgress: null,
          workerError: message,
        });
        return false;
      }
    },

    resetToOriginal: async () => {
      if (!get().hasModel) return;

      set({
        workerStatus: 'processing',
        workerProgress: { stage: 'Restoring original B-Rep…', percent: 30 },
        workerError: null,
      });

      try {
        const result = await cadWorkerClient.resetToOriginal();
        const dims = result.bbox.dimensions;

        set({
          mesh: result.mesh,
          bbox: result.bbox,
          topology: result.topology,
          validation: result.validation,
          currentDimensions: dims,
          appliedScale: { x: 1, y: 1, z: 1 },
          preview: {
            enabled: get().preview.enabled,
            isDirty: false,
            targetDimensions: { ...dims },
            scale: { x: 1, y: 1, z: 1 },
          },
          isModified: false,
          hasUnsavedChanges: false,
          workerStatus: 'idle',
          workerProgress: null,
          workerError: null,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to reset CAD model';
        set({
          workerStatus: 'error',
          workerProgress: null,
          workerError: message,
        });
      }
    },

    exportStep: async (filename) => {
      const state = get();
      if (!canExportStep(state)) {
        throw new Error(
          'Export STEP is disabled until pending preview changes are applied and B-Rep validation passes.',
        );
      }

      set({
        workerStatus: 'processing',
        workerProgress: { stage: 'Generating STEP file…', percent: 40 },
        workerError: null,
      });

      try {
        const exported = await cadWorkerClient.exportStep(filename);
        set({ workerStatus: 'idle', workerProgress: null });
        return exported;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to export STEP file';
        set({
          workerStatus: 'error',
          workerProgress: null,
          workerError: message,
        });
        throw err;
      }
    },

    setDisplayUnit: (displayUnit) => set({ displayUnit }),

    markSaved: () => set({ hasUnsavedChanges: false }),

    clearModel: () => {
      const key = get().cacheKey;
      if (key) {
        stepFileCache.delete(key);
      }
      set({
        hasModel: false,
        filename: null,
        fileSizeBytes: 0,
        cacheKey: null,
        originalDimensions: null,
        currentDimensions: null,
        bbox: null,
        topology: null,
        validation: null,
        mesh: null,
        appliedScale: { x: 1, y: 1, z: 1 },
        preview: DEFAULT_PREVIEW,
        isModified: false,
        hasUnsavedChanges: false,
        workerError: null,
        workerProgress: null,
      });
    },

    clearWorkerError: () => set({ workerError: null, workerStatus: 'idle' }),
  };
});
