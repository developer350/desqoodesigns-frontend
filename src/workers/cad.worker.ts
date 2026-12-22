import type { Shape3D } from 'replicad';
import type { BoundingBox3D, BrepValidationResult, MeshPayload } from '../types/cad';
import type { CadWorkerRequest, CadWorkerResponse } from '../types/cadWorker';
import { computeSha256Hex } from '../utils/hash';
import { isValidScaleFactor } from '../utils/validation';
import {
  exportShapeToStepBuffer,
  extractBoundingBox,
  initOpenCascade,
  loadStepShape,
  supportsNonUniformBrep,
  tessellateShape,
  transformBrepShape,
  validateBrepShape,
} from './cadGeometry';
import { nonUniformScaleStepBuffer } from './fullOcctGTransform';

interface WorkerState {
  originalShape: Shape3D | null;
  originalBbox: BoundingBox3D | null;
  currentShape: Shape3D | null;
  currentValidation: BrepValidationResult | null;
}

const state: WorkerState = {
  originalShape: null,
  originalBbox: null,
  currentShape: null,
  currentValidation: null,
};

function emitProgress(stage: string, percent: number): void {
  const msg: CadWorkerResponse = {
    id: 'progress',
    type: 'PROGRESS',
    stage,
    percent,
  };
  self.postMessage(msg);
}

function getMeshTransferables(mesh: MeshPayload): Transferable[] {
  return [
    mesh.positions.buffer,
    mesh.normals.buffer,
    mesh.indices.buffer,
    mesh.edgePositions.buffer,
  ];
}

function disposeShapeSafely(shape: Shape3D | null, exclude?: Shape3D | null): void {
  if (!shape || shape === exclude) return;
  try {
    shape.delete();
  } catch {
    // Ignore double-delete or already-freed WASM pointers
  }
}

self.onmessage = async (event: MessageEvent<CadWorkerRequest>) => {
  const req = event.data;

  try {
    switch (req.type) {
      case 'INIT': {
        emitProgress('Initializing OpenCascade WASM kernel…', 20);
        const engineVersion = await initOpenCascade();
        emitProgress('CAD kernel ready', 100);
        const response: CadWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'INIT',
          data: { initialized: true, engineVersion },
        };
        self.postMessage(response);
        break;
      }

      case 'IMPORT_STEP': {
        emitProgress('Parsing STEP B-Rep geometry…', 25);
        const shape = await loadStepShape(req.payload.buffer);

        // Clean up previous shapes
        disposeShapeSafely(state.currentShape, state.originalShape);
        disposeShapeSafely(state.originalShape);

        emitProgress('Computing bounding box & validating B-Rep…', 55);
        const bbox = extractBoundingBox(shape);
        const validation = validateBrepShape(shape, bbox);

        emitProgress('Tessellating 3D display mesh…', 80);
        const { mesh, topology } = tessellateShape(shape);

        state.originalShape = shape;
        state.originalBbox = bbox;
        state.currentShape = shape;
        state.currentValidation = validation;

        emitProgress('Model ready', 100);
        const response: CadWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'IMPORT_STEP',
          data: {
            filename: req.payload.filename,
            mesh,
            bbox,
            originalDimensions: bbox.dimensions,
            topology,
            validation,
          },
        };
        self.postMessage(response, getMeshTransferables(mesh));
        break;
      }

      case 'APPLY_TRANSFORM': {
        if (!state.originalShape || !state.originalBbox) {
          throw new Error('No CAD model is loaded in the worker.');
        }

        const { scaleMode, scaleX, scaleY, scaleZ, anchor } = req.payload;
        if (
          !isValidScaleFactor(scaleX) ||
          !isValidScaleFactor(scaleY) ||
          !isValidScaleFactor(scaleZ)
        ) {
          throw new Error('Scale factors must be finite numbers between 0.001 and 1000.');
        }

        const isUniform =
          Math.abs(scaleX - scaleY) < 1e-6 && Math.abs(scaleY - scaleZ) < 1e-6;

        let candidateShape: Shape3D;
        if (!isUniform && !supportsNonUniformBrep()) {
          emitProgress('Loading OpenCascade GTransform kernel…', 25);
          const origStepBuffer = await exportShapeToStepBuffer(state.originalShape);
          emitProgress('Executing non-uniform B-Rep transform…', 50);
          const scaledStepBuffer = await nonUniformScaleStepBuffer(
            origStepBuffer,
            state.originalBbox,
            { scaleX, scaleY, scaleZ, anchor },
          );
          candidateShape = await loadStepShape(scaledStepBuffer);
        } else {
          emitProgress('Transforming B-Rep geometry…', 35);
          candidateShape = transformBrepShape(state.originalShape, state.originalBbox, {
            scaleMode: isUniform ? 'uniform' : scaleMode,
            scaleX,
            scaleY,
            scaleZ,
            anchor,
          });
        }

        emitProgress('Running BRepCheck_Analyzer…', 65);
        const candidateBbox = extractBoundingBox(candidateShape);
        const validation = validateBrepShape(candidateShape, candidateBbox);

        if (!validation.brepValid) {
          // Discard invalid candidate and preserve last valid currentShape
          disposeShapeSafely(candidateShape);
          const fallbackShape = state.currentShape ?? state.originalShape;
          const fallbackBbox = extractBoundingBox(fallbackShape);
          const { mesh, topology } = tessellateShape(fallbackShape);

          const response: CadWorkerResponse = {
            id: req.id,
            ok: true,
            type: 'APPLY_TRANSFORM',
            data: {
              mesh,
              bbox: fallbackBbox,
              topology,
              validation,
              appliedScale: { scaleMode, scaleX, scaleY, scaleZ, anchor },
            },
          };
          self.postMessage(response, getMeshTransferables(mesh));
          break;
        }

        // Replace currentShape only when B-Rep validation succeeds
        disposeShapeSafely(state.currentShape, state.originalShape);
        state.currentShape = candidateShape;
        state.currentValidation = validation;

        emitProgress('Tessellating updated B-Rep…', 85);
        const { mesh, topology } = tessellateShape(candidateShape);

        emitProgress('Transform applied', 100);
        const response: CadWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'APPLY_TRANSFORM',
          data: {
            mesh,
            bbox: candidateBbox,
            topology,
            validation,
            appliedScale: { scaleMode, scaleX, scaleY, scaleZ, anchor },
          },
        };
        self.postMessage(response, getMeshTransferables(mesh));
        break;
      }

      case 'RESET_TO_ORIGINAL': {
        if (!state.originalShape) {
          throw new Error('No original CAD model is loaded.');
        }

        emitProgress('Restoring original B-Rep…', 40);
        disposeShapeSafely(state.currentShape, state.originalShape);
        state.currentShape = state.originalShape;

        const bbox = extractBoundingBox(state.originalShape);
        const validation = validateBrepShape(state.originalShape, bbox);
        state.currentValidation = validation;

        const { mesh, topology } = tessellateShape(state.originalShape);

        emitProgress('Original model restored', 100);
        const response: CadWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'RESET_TO_ORIGINAL',
          data: {
            mesh,
            bbox,
            topology,
            validation,
          },
        };
        self.postMessage(response, getMeshTransferables(mesh));
        break;
      }

      case 'EXPORT_STEP': {
        if (!state.currentShape || !state.currentValidation?.brepValid) {
          throw new Error(
            'Cannot export STEP: current B-Rep geometry is missing or failed validation.',
          );
        }

        emitProgress('Serializing STEP AP214/AP203 file…', 50);
        const buffer = await exportShapeToStepBuffer(state.currentShape);
        const checksumSha256 = await computeSha256Hex(buffer);

        emitProgress('Export complete', 100);
        const response: CadWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'EXPORT_STEP',
          data: {
            filename: req.payload.filename,
            buffer,
            sizeBytes: buffer.byteLength,
            checksumSha256,
          },
        };
        self.postMessage(response, [buffer]);
        break;
      }

      case 'DISPOSE': {
        disposeShapeSafely(state.currentShape, state.originalShape);
        disposeShapeSafely(state.originalShape);
        state.originalShape = null;
        state.originalBbox = null;
        state.currentShape = null;
        state.currentValidation = null;

        const response: CadWorkerResponse = {
          id: req.id,
          ok: true,
          type: 'DISPOSE',
          data: { disposed: true },
        };
        self.postMessage(response);
        break;
      }
    }
  } catch (err) {
    const response: CadWorkerResponse = {
      id: req.id,
      ok: false,
      type: req.type,
      error: {
        code: 'CAD_WORKER_ERROR',
        message: err instanceof Error ? err.message : 'Unknown CAD worker error',
      },
    };
    self.postMessage(response);
  }
};
