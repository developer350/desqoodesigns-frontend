import type { AnchorMode, BoundingBox3D } from '../types/cad';
import { getAnchorPoint } from './cadGeometry';

interface FullOcInstance {
  FS: {
    createDataFile: (
      parent: string,
      name: string,
      data: Uint8Array,
      canRead: boolean,
      canWrite: boolean,
    ) => void;
    readFile: (path: string) => Uint8Array;
    unlink: (path: string) => void;
  };
  STEPControl_Reader_1: new () => {
    ReadFile: (filename: string) => unknown;
    TransferRoots: (progress: unknown) => number;
    OneShape: () => unknown;
    delete: () => void;
  };
  STEPControl_Writer_1: new () => {
    Transfer: (
      shape: unknown,
      mode: unknown,
      compgraph: boolean,
      progress: unknown,
    ) => unknown;
    Write: (filename: string) => unknown;
    delete: () => void;
  };
  STEPControl_StepModelType: {
    STEPControl_AsIs: unknown;
  };
  Message_ProgressRange_1: new () => { delete: () => void };
  gp_Mat_1: new () => {
    SetDiagonal: (x: number, y: number, z: number) => void;
    delete: () => void;
  };
  gp_XYZ_2: new (x: number, y: number, z: number) => { delete: () => void };
  gp_GTrsf_1: new () => {
    SetVectorialPart: (mat: unknown) => void;
    SetTranslationPart: (vec: unknown) => void;
    delete: () => void;
  };
  BRepBuilderAPI_GTransform_2: new (
    shape: unknown,
    gtrsf: unknown,
    copy: boolean,
  ) => {
    Shape: () => unknown;
    delete: () => void;
  };
}

let fullOcPromise: Promise<FullOcInstance> | null = null;

async function getFullOpenCascade(): Promise<FullOcInstance> {
  if (!fullOcPromise) {
    fullOcPromise = (async () => {
      const [{ default: initOcModule }, { default: ocFullWasmUrl }] = await Promise.all([
        import('opencascade.js/dist/opencascade.full.js'),
        import('opencascade.js/dist/opencascade.full.wasm?url'),
      ]);
      const initFn = initOcModule as unknown as (opts: {
        locateFile: (path: string) => string;
      }) => Promise<FullOcInstance>;
      return initFn({
        locateFile(path: string) {
          if (path.endsWith('.wasm')) {
            return ocFullWasmUrl;
          }
          return path;
        },
      });
    })();
  }
  return fullOcPromise;
}

/**
 * Executes real non-uniform B-Rep affine scaling (gp_GTrsf + BRepBuilderAPI_GTransform_2)
 * using the full opencascade.js WASM build and returns a valid STEP ArrayBuffer.
 */
export async function nonUniformScaleStepBuffer(
  stepBuffer: ArrayBuffer,
  originalBbox: BoundingBox3D,
  options: {
    scaleX: number;
    scaleY: number;
    scaleZ: number;
    anchor: AnchorMode;
  },
): Promise<ArrayBuffer> {
  const oc = await getFullOpenCascade();
  const [ax, ay, az] = getAnchorPoint(originalBbox, options.anchor);

  const inName = `in_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.step`;
  const outName = `out_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.step`;

  oc.FS.createDataFile('/', inName, new Uint8Array(stepBuffer), true, true);

  const progress = new oc.Message_ProgressRange_1();
  const reader = new oc.STEPControl_Reader_1();
  const writer = new oc.STEPControl_Writer_1();
  const mat = new oc.gp_Mat_1();
  const vec = new oc.gp_XYZ_2(
    ax * (1 - options.scaleX),
    ay * (1 - options.scaleY),
    az * (1 - options.scaleZ),
  );
  const gtrsf = new oc.gp_GTrsf_1();

  try {
    reader.ReadFile(`/${inName}`);
    reader.TransferRoots(progress);
    const shape = reader.OneShape();

    mat.SetDiagonal(options.scaleX, options.scaleY, options.scaleZ);
    gtrsf.SetVectorialPart(mat);
    gtrsf.SetTranslationPart(vec);

    const builder = new oc.BRepBuilderAPI_GTransform_2(shape, gtrsf, true);
    try {
      const transformed = builder.Shape();
      writer.Transfer(
        transformed,
        oc.STEPControl_StepModelType.STEPControl_AsIs,
        true,
        progress,
      );
      writer.Write(`/${outName}`);
      const outBytes = oc.FS.readFile(`/${outName}`);
      const copy = new Uint8Array(outBytes.byteLength);
      copy.set(outBytes);
      return copy.buffer;
    } finally {
      builder.delete();
    }
  } finally {
    gtrsf.delete();
    vec.delete();
    mat.delete();
    writer.delete();
    reader.delete();
    progress.delete();
    try {
      oc.FS.unlink(`/${inName}`);
    } catch {
      // ignore cleanup errors
    }
    try {
      oc.FS.unlink(`/${outName}`);
    } catch {
      // ignore cleanup errors
    }
  }
}
