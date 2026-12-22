import type { CadUnit } from '../types/cad';

const MM_PER_UNIT: Record<CadUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
};

const DEFAULT_DECIMALS: Record<CadUnit, number> = {
  mm: 2,
  cm: 3,
  m: 4,
  in: 3,
};

/**
 * Convert a value in millimeters (canonical CAD unit) to a display unit.
 */
export function fromMm(valueMm: number, unit: CadUnit): number {
  if (!Number.isFinite(valueMm)) return 0;
  return valueMm / MM_PER_UNIT[unit];
}

/**
 * Convert a value from a display unit back to millimeters.
 */
export function toMm(value: number, unit: CadUnit): number {
  if (!Number.isFinite(value)) return 0;
  return value * MM_PER_UNIT[unit];
}

/**
 * Format a millimeter measurement in the requested display unit.
 */
export function formatDimension(
  valueMm: number,
  unit: CadUnit = 'mm',
  decimals = DEFAULT_DECIMALS[unit],
): string {
  const converted = fromMm(valueMm, unit);
  return `${converted.toFixed(decimals)} ${unit}`;
}

/**
 * Format a millimeter measurement as a plain numeric string without unit suffix.
 */
export function formatDimensionNumber(
  valueMm: number,
  unit: CadUnit = 'mm',
  decimals = DEFAULT_DECIMALS[unit],
): string {
  const converted = fromMm(valueMm, unit);
  return Number(converted.toFixed(decimals)).toString();
}

/**
 * Format a scale factor nicely (e.g., 1.250x).
 */
export function formatScaleFactor(scale: number): string {
  if (!Number.isFinite(scale)) return '1.000x';
  return `${scale.toFixed(3)}x`;
}

/**
 * Format byte size into human-readable units.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}
