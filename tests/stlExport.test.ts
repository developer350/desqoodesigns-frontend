import { describe, expect, it } from 'vitest';
import { buildBinaryStlFromMesh } from '../src/utils/stlExport';

describe('buildBinaryStlFromMesh', () => {
  it('encodes a valid binary STL with header, triangle count, and normal', () => {
    const mesh = {
      positions: new Float32Array([
        0, 0, 0,
        10, 0, 0,
        0, 20, 0,
      ]),
      normals: new Float32Array([
        0, 0, 1,
        0, 0, 1,
        0, 0, 1,
      ]),
      indices: new Uint32Array([0, 1, 2]),
      edgePositions: new Float32Array([]),
    };

    const buffer = buildBinaryStlFromMesh(mesh);
    expect(buffer.byteLength).toBe(84 + 50);

    const view = new DataView(buffer);
    expect(view.getUint32(80, true)).toBe(1);
    // Normal should be (0, 0, 1)
    expect(view.getFloat32(84, true)).toBeCloseTo(0);
    expect(view.getFloat32(88, true)).toBeCloseTo(0);
    expect(view.getFloat32(92, true)).toBeCloseTo(1);
    // Vertex 2 (10, 0, 0)
    expect(view.getFloat32(108, true)).toBeCloseTo(10);
    // Vertex 3 (0, 20, 0)
    expect(view.getFloat32(124, true)).toBeCloseTo(20);
  });
});
