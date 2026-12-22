import type { Dimensions3D } from '../types/cad';

/**
 * Sanitize a string for safe filesystem/export naming.
 */
export function sanitizeBaseName(name: string): string {
  const stripped = name
    .replace(/\.(step|stp)$/i, '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return stripped || 'cad_model';
}

/**
 * Generate a safe, descriptive STEP export filename including dimensions in mm.
 * Example: bracket_120x80x45mm.step
 */
export function generateExportFilename(
  originalFilename: string,
  dimensions?: Dimensions3D | null,
  versionNumber?: number | null,
): string {
  const base = sanitizeBaseName(originalFilename);
  const parts: string[] = [base];

  if (versionNumber && versionNumber >= 1) {
    parts.push(`v${versionNumber}`);
  }

  if (dimensions) {
    const l = Math.round(dimensions.length * 10) / 10;
    const d = Math.round(dimensions.depth * 10) / 10;
    const h = Math.round(dimensions.height * 10) / 10;
    parts.push(`${l}x${d}x${h}mm`);
  }

  return `${parts.join('_')}.step`;
}
