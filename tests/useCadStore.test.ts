import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canExportStep, useCadStore } from '../src/store/useCadStore';

const mockMesh = {
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  indices: new Uint32Array([0, 1, 2]),
  edgePositions: new Float32Array([0, 0, 0, 1, 0, 0]),
};

const mockTopology = {
  faces: 6,
  edges: 12,
  solids: 1,
  shells: 1,
  volumeMm3: 1000,
  triangleCount: 12,
  vertexCount: 8,
};

vi.mock('../src/services/cadWorkerClient', () => ({
  cadWorkerClient: {
    onProgress: vi.fn(() => () => {}),
    importStep: vi.fn(async (_buffer: ArrayBuffer, filename: string) => ({
      filename,
      mesh: mockMesh,
      bbox: {
        min: [0, 0, 0],
        max: [100, 50, 25],
        dimensions: { length: 100, depth: 50, height: 25 },
        center: [50, 25, 12.5],
      },
      originalDimensions: { length: 100, depth: 50, height: 25 },
      topology: mockTopology,
      validation: { brepValid: true, errors: [], warnings: [] },
    })),
    applyTransform: vi.fn(async (payload: { scaleX: number; scaleY: number; scaleZ: number }) => ({
      mesh: mockMesh,
      bbox: {
        min: [0, 0, 0],
        max: [100 * payload.scaleX, 50 * payload.scaleY, 25 * payload.scaleZ],
        dimensions: {
          length: 100 * payload.scaleX,
          depth: 50 * payload.scaleY,
          height: 25 * payload.scaleZ,
        },
        center: [50 * payload.scaleX, 25 * payload.scaleY, 12.5 * payload.scaleZ],
      },
      topology: mockTopology,
      validation: { brepValid: true, errors: [], warnings: [] },
      appliedScale: payload,
    })),
    resetToOriginal: vi.fn(async () => ({
      mesh: mockMesh,
      bbox: {
        min: [0, 0, 0],
        max: [100, 50, 25],
        dimensions: { length: 100, depth: 50, height: 25 },
        center: [50, 25, 12.5],
      },
      topology: mockTopology,
      validation: { brepValid: true, errors: [], warnings: [] },
    })),
    exportStep: vi.fn(async (filename: string) => ({
      filename,
      buffer: new TextEncoder().encode('ISO-10303-21;\nEND-ISO-10303-21;').buffer,
      sizeBytes: 31,
      checksumSha256: 'a'.repeat(64),
    })),
  },
}));

describe('useCadStore', () => {
  beforeEach(() => {
    useCadStore.getState().clearModel();
    useCadStore.getState().setScaleMode('uniform');
  });

  it('gates Export STEP when no model is loaded', () => {
    expect(canExportStep(useCadStore.getState())).toBe(false);
  });

  it('sets preview.isDirty on dimension edit, blocks Export STEP, and unlocks after Apply', async () => {
    const buffer = new TextEncoder().encode('ISO-10303-21;\n').buffer;
    await useCadStore.getState().importStepBuffer(buffer, 'box.step', buffer.byteLength);

    expect(canExportStep(useCadStore.getState())).toBe(true);
    expect(useCadStore.getState().preview.isDirty).toBe(false);

    // Uniform scale: doubling length from 100 -> 200 doubles depth and height
    useCadStore.getState().setTargetDimension('length', 200);
    const dirtyState = useCadStore.getState();
    expect(dirtyState.preview.isDirty).toBe(true);
    expect(dirtyState.preview.targetDimensions).toEqual({
      length: 200,
      depth: 100,
      height: 50,
    });
    expect(canExportStep(dirtyState)).toBe(false);

    // Apply B-Rep transform
    const applied = await useCadStore.getState().applyChanges();
    expect(applied).toBe(true);

    const appliedState = useCadStore.getState();
    expect(appliedState.preview.isDirty).toBe(false);
    expect(appliedState.isModified).toBe(true);
    expect(appliedState.currentDimensions).toEqual({
      length: 200,
      depth: 100,
      height: 50,
    });
    expect(canExportStep(appliedState)).toBe(true);
  });

  it('restores original dimensions and clears modified state on resetToOriginal', async () => {
    const buffer = new TextEncoder().encode('ISO-10303-21;\n').buffer;
    await useCadStore.getState().importStepBuffer(buffer, 'box.step', buffer.byteLength);

    useCadStore.getState().setTargetDimension('length', 200);
    await useCadStore.getState().applyChanges();
    expect(useCadStore.getState().isModified).toBe(true);

    await useCadStore.getState().resetToOriginal();
    const resetState = useCadStore.getState();
    expect(resetState.isModified).toBe(false);
    expect(resetState.preview.isDirty).toBe(false);
    expect(resetState.currentDimensions).toEqual({
      length: 100,
      depth: 50,
      height: 25,
    });
    expect(canExportStep(resetState)).toBe(true);
  });

  it('updates only the edited axis when scaleMode is non_uniform', async () => {
    useCadStore.getState().setScaleMode('non_uniform');
    const buffer = new TextEncoder().encode('ISO-10303-21;\n').buffer;
    await useCadStore.getState().importStepBuffer(buffer, 'box.step', buffer.byteLength);

    useCadStore.getState().setTargetDimension('length', 200);
    expect(useCadStore.getState().preview.targetDimensions).toEqual({
      length: 200,
      depth: 50,
      height: 25,
    });
  });
});
