import type { MeshPayload } from '../types/cad';

/**
 * Builds a standard binary STL ArrayBuffer from a tessellated MeshPayload.
 * Coordinates are already in canonical millimetres (Z-up: X=Length, Y=Depth, Z=Height).
 */
export function buildBinaryStlFromMesh(mesh: MeshPayload, headerText = 'Desqoo CAD Studio Lite'): ArrayBuffer {
  const triangleCount = Math.floor(mesh.indices.length / 3);
  const buffer = new ArrayBuffer(84 + triangleCount * 50);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const encoder = new TextEncoder();
  const encodedHeader = encoder.encode(headerText);
  bytes.set(encodedHeader.subarray(0, 80), 0);

  view.setUint32(80, triangleCount, true);

  let offset = 84;
  const pos = mesh.positions;
  const idx = mesh.indices;

  for (let t = 0; t < triangleCount; t += 1) {
    const i0 = (idx[t * 3] ?? 0) * 3;
    const i1 = (idx[t * 3 + 1] ?? 0) * 3;
    const i2 = (idx[t * 3 + 2] ?? 0) * 3;

    const x0 = pos[i0] ?? 0;
    const y0 = pos[i0 + 1] ?? 0;
    const z0 = pos[i0 + 2] ?? 0;

    const x1 = pos[i1] ?? 0;
    const y1 = pos[i1 + 1] ?? 0;
    const z1 = pos[i1 + 2] ?? 0;

    const x2 = pos[i2] ?? 0;
    const y2 = pos[i2 + 1] ?? 0;
    const z2 = pos[i2 + 2] ?? 0;

    // Face normal via cross product (v1 - v0) x (v2 - v0)
    const ux = x1 - x0;
    const uy = y1 - y0;
    const uz = z1 - z0;
    const vx = x2 - x0;
    const vy = y2 - y0;
    const vz = z2 - z0;

    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 0) {
      nx /= len;
      ny /= len;
      nz /= len;
    }

    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);

    view.setFloat32(offset + 12, x0, true);
    view.setFloat32(offset + 16, y0, true);
    view.setFloat32(offset + 20, z0, true);

    view.setFloat32(offset + 24, x1, true);
    view.setFloat32(offset + 28, y1, true);
    view.setFloat32(offset + 32, z1, true);

    view.setFloat32(offset + 36, x2, true);
    view.setFloat32(offset + 40, y2, true);
    view.setFloat32(offset + 44, z2, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return buffer;
}
