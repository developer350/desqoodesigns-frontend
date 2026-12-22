import { getOC, importSTEP, isShape3D, setOC, cast, type Shape3D } from 'replicad';
import opencascade from 'replicad-opencascadejs';
import opencascadeWasmUrl from 'replicad-opencascadejs/src/replicad_single.wasm?url';
import type {
  AnchorMode,
  BoundingBox3D,
  BrepValidationResult,
  CadTopologyMetrics,
  MeshPayload,
  ScaleMode,
} from '../types/cad';

// Minimal structural type for OpenCascade instance methods we invoke directly
export interface OcInstance {
  BRepCheck_Analyzer: new (shape: unknown, geomCtrl: boolean, isParallel: boolean) => {
    IsValid_2: () => boolean;
    delete: () => void;
  };
  gp_Pnt_3: new (x: number, y: number, z: number) => { delete: () => void };
  gp_Trsf_1: new () => {
    SetScale: (pnt: unknown, scale: number) => void;
    delete: () => void;
  };
  gp_GTrsf_1: new () => {
    SetVectorialPart: (mat: unknown) => void;
    SetTranslationPart: (vec: unknown) => void;
    delete: () => void;
  };
  gp_Mat_1: new () => {
    SetDiagonal: (x: number, y: number, z: number) => void;
    delete: () => void;
  };
  gp_XYZ_2: new (x: number, y: number, z: number) => { delete: () => void };
  BRepBuilderAPI_Transform_2: new (
    shape: unknown,
    trsf: unknown,
    copy: boolean,
  ) => {
    Shape: () => unknown;
    delete: () => void;
  };
  BRepBuilderAPI_GTransform_2?: new (
    shape: unknown,
    gtrsf: unknown,
    copy: boolean,
  ) => {
    Shape: () => unknown;
    delete: () => void;
  };
  TopExp_Explorer_2: new (
    shape: unknown,
    toFind: unknown,
    toAvoid?: unknown,
  ) => {
    More: () => boolean;
    Next: () => void;
    delete: () => void;
  };
  TopAbs_ShapeEnum: {
    TopAbs_FACE: unknown;
    TopAbs_EDGE: unknown;
    TopAbs_SOLID: unknown;
    TopAbs_SHELL: unknown;
    TopAbs_SHAPE: unknown;
  };
  GProp_GProps_1: new () => {
    Mass: () => number;
    delete: () => void;
  };
  BRepGProp: {
    VolumeProperties_1: (
      shape: unknown,
      props: unknown,
      onlyClosed: boolean,
      skipShared: boolean,
      useTriangulation: boolean,
    ) => void;
  };
}

let initialized = false;

export async function initOpenCascade(): Promise<string> {
  if (initialized) {
    return 'replicad-opencascadejs';
  }

  const oc = await (opencascade as unknown as (opts: {
    locateFile: (path: string) => string;
  }) => Promise<unknown>)({
    locateFile: (path: string) => {
      if (path.endsWith('.wasm')) {
        return opencascadeWasmUrl;
      }
      return path;
    },
  });

  setOC(oc as Parameters<typeof setOC>[0]);
  initialized = true;
  return 'replicad-opencascadejs';
}

export async function loadStepShape(buffer: ArrayBuffer): Promise<Shape3D> {
  const blob = new Blob([buffer], { type: 'application/step' });
  const shape = await importSTEP(blob);
  if (!isShape3D(shape)) {
    shape.delete();
    throw new Error('Imported STEP file does not contain a valid 3D solid, shell, or compound.');
  }
  return shape;
}

export function extractBoundingBox(shape: Shape3D): BoundingBox3D {
  const [[minX, minY, minZ], [maxX, maxY, maxZ]] = shape.boundingBox.bounds;
  const length = Math.max(0, maxX - minX);
  const depth = Math.max(0, maxY - minY);
  const height = Math.max(0, maxZ - minZ);

  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    dimensions: {
      length,
      depth,
      height,
    },
    center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
  };
}

function countSubShapes(oc: OcInstance, wrapped: unknown, shapeType: unknown): number {
  const explorer = new oc.TopExp_Explorer_2(
    wrapped,
    shapeType,
    oc.TopAbs_ShapeEnum.TopAbs_SHAPE,
  );
  let count = 0;
  try {
    while (explorer.More()) {
      count += 1;
      explorer.Next();
    }
  } finally {
    explorer.delete();
  }
  return count;
}

function computeVolumeMm3(oc: OcInstance, wrapped: unknown): number | null {
  const props = new oc.GProp_GProps_1();
  try {
    oc.BRepGProp.VolumeProperties_1(wrapped, props, false, false, false);
    const vol = props.Mass();
    return Number.isFinite(vol) && vol >= 0 ? vol : null;
  } catch {
    return null;
  } finally {
    props.delete();
  }
}

export function validateBrepShape(shape: Shape3D, bbox: BoundingBox3D): BrepValidationResult {
  const oc = getOC() as unknown as OcInstance;
  const errors: string[] = [];
  const warnings: string[] = [];

  let analyzerValid = false;
  const analyzer = new oc.BRepCheck_Analyzer(shape.wrapped, true, false);
  try {
    analyzerValid = Boolean(analyzer.IsValid_2());
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'BRepCheck_Analyzer failed');
  } finally {
    analyzer.delete();
  }

  if (!analyzerValid) {
    errors.push('BRepCheck_Analyzer reported invalid B-Rep topology or geometry.');
  }

  const { length, depth, height } = bbox.dimensions;
  if (
    !Number.isFinite(length) ||
    !Number.isFinite(depth) ||
    !Number.isFinite(height) ||
    length <= 0 ||
    depth <= 0 ||
    height <= 0
  ) {
    errors.push('Degenerate bounding box: all dimensions must be positive finite numbers.');
  }

  return {
    brepValid: errors.length === 0,
    errors,
    warnings,
  };
}

export function tessellateShape(
  shape: Shape3D,
  tolerance = 0.1,
  angularTolerance = 0.3,
): { mesh: MeshPayload; topology: CadTopologyMetrics } {
  const oc = getOC() as unknown as OcInstance;

  const meshData = shape.mesh({ tolerance, angularTolerance });
  const edgeData = shape.meshEdges({ tolerance, angularTolerance });

  const positions = new Float32Array(meshData.vertices);
  const normals = new Float32Array(meshData.normals);
  const indices = new Uint32Array(meshData.triangles);
  const edgePositions = new Float32Array(edgeData.lines);

  const faces = countSubShapes(oc, shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE);
  const edges = countSubShapes(oc, shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_EDGE);
  const solids = countSubShapes(oc, shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SOLID);
  const shells = countSubShapes(oc, shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SHELL);
  const volumeMm3 = computeVolumeMm3(oc, shape.wrapped);

  return {
    mesh: {
      positions,
      normals,
      indices,
      edgePositions,
    },
    topology: {
      faces,
      edges,
      solids,
      shells,
      volumeMm3,
      triangleCount: Math.floor(indices.length / 3),
      vertexCount: Math.floor(positions.length / 3),
    },
  };
}

export function getAnchorPoint(bbox: BoundingBox3D, anchor: AnchorMode): [number, number, number] {
  switch (anchor) {
    case 'center':
      return bbox.center;
    case 'min_z_center':
      return [bbox.center[0], bbox.center[1], bbox.min[2]];
    case 'origin':
      return [0, 0, 0];
  }
}

export function supportsNonUniformBrep(): boolean {
  const oc = getOC() as unknown as OcInstance;
  return typeof oc.BRepBuilderAPI_GTransform_2 === 'function';
}

export function scaleMeshAndBbox(
  mesh: MeshPayload,
  originalBbox: BoundingBox3D,
  options: { scaleX: number; scaleY: number; scaleZ: number; anchor: AnchorMode },
): { mesh: MeshPayload; bbox: BoundingBox3D } {
  const [ax, ay, az] = getAnchorPoint(originalBbox, options.anchor);
  const { scaleX, scaleY, scaleZ } = options;

  const scaleCoords = (src: Float32Array): Float32Array => {
    const out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i += 3) {
      out[i] = ax + ((src[i] ?? 0) - ax) * scaleX;
      out[i + 1] = ay + ((src[i + 1] ?? 0) - ay) * scaleY;
      out[i + 2] = az + ((src[i + 2] ?? 0) - az) * scaleZ;
    }
    return out;
  };

  const positions = scaleCoords(mesh.positions);
  const edgePositions = scaleCoords(mesh.edgePositions);
  const normals = new Float32Array(mesh.normals);
  const indices = new Uint32Array(mesh.indices);

  // Recompute normals for non-uniform scaling (N' = normalize(N / S))
  const invX = scaleX !== 0 ? 1 / scaleX : 1;
  const invY = scaleY !== 0 ? 1 / scaleY : 1;
  const invZ = scaleZ !== 0 ? 1 / scaleZ : 1;
  for (let i = 0; i < normals.length; i += 3) {
    const nx = (normals[i] ?? 0) * invX;
    const ny = (normals[i + 1] ?? 0) * invY;
    const nz = (normals[i + 2] ?? 0) * invZ;
    const len = Math.hypot(nx, ny, nz) || 1;
    normals[i] = nx / len;
    normals[i + 1] = ny / len;
    normals[i + 2] = nz / len;
  }

  const minX = ax + (originalBbox.min[0] - ax) * scaleX;
  const minY = ay + (originalBbox.min[1] - ay) * scaleY;
  const minZ = az + (originalBbox.min[2] - az) * scaleZ;
  const maxX = ax + (originalBbox.max[0] - ax) * scaleX;
  const maxY = ay + (originalBbox.max[1] - ay) * scaleY;
  const maxZ = az + (originalBbox.max[2] - az) * scaleZ;

  return {
    mesh: { positions, normals, indices, edgePositions },
    bbox: {
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
      dimensions: {
        length: Math.abs(maxX - minX),
        depth: Math.abs(maxY - minY),
        height: Math.abs(maxZ - minZ),
      },
      center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
    },
  };
}

export function transformBrepShape(
  originalShape: Shape3D,
  originalBbox: BoundingBox3D,
  options: {
    scaleMode: ScaleMode;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
    anchor: AnchorMode;
  },
): Shape3D {
  const oc = getOC() as unknown as OcInstance;
  const [ax, ay, az] = getAnchorPoint(originalBbox, options.anchor);

  const isUniform =
    options.scaleMode === 'uniform' &&
    Math.abs(options.scaleX - options.scaleY) < 1e-6 &&
    Math.abs(options.scaleY - options.scaleZ) < 1e-6;

  if (isUniform) {
    const pnt = new oc.gp_Pnt_3(ax, ay, az);
    const trsf = new oc.gp_Trsf_1();
    try {
      trsf.SetScale(pnt, options.scaleX);
      const builder = new oc.BRepBuilderAPI_Transform_2(originalShape.wrapped, trsf, true);
      try {
        return cast(builder.Shape() as Parameters<typeof cast>[0]) as Shape3D;
      } finally {
        builder.delete();
      }
    } finally {
      trsf.delete();
      pnt.delete();
    }
  }

  if (!oc.BRepBuilderAPI_GTransform_2) {
    throw new Error(
      'Non-uniform B-Rep scaling is not supported by the browser OpenCascade WASM build (BRepBuilderAPI_GTransform is unavailable). Use Aspect Ratio Lock (uniform scaling) for B-Rep modification and STEP export, or use Live 3D Preview for visual-only non-uniform scaling.',
    );
  }

  // Non-uniform affine scaling around anchor: p' = S * p + (1 - S) * anchor
  const mat = new oc.gp_Mat_1();
  const vec = new oc.gp_XYZ_2(
    ax * (1 - options.scaleX),
    ay * (1 - options.scaleY),
    az * (1 - options.scaleZ),
  );
  const gtrsf = new oc.gp_GTrsf_1();

  try {
    mat.SetDiagonal(options.scaleX, options.scaleY, options.scaleZ);
    gtrsf.SetVectorialPart(mat);
    gtrsf.SetTranslationPart(vec);

    const builder = new oc.BRepBuilderAPI_GTransform_2(originalShape.wrapped, gtrsf, true);
    try {
      return cast(builder.Shape() as Parameters<typeof cast>[0]) as Shape3D;
    } finally {
      builder.delete();
    }
  } finally {
    gtrsf.delete();
    vec.delete();
    mat.delete();
  }
}

export async function exportShapeToStepBuffer(shape: Shape3D): Promise<ArrayBuffer> {
  const blob = shape.blobSTEP();
  return blob.arrayBuffer();
}
