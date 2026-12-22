import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatDimension,
  formatDimensionNumber,
  formatScaleFactor,
  fromMm,
  toMm,
} from '../src/utils/units';

describe('units utility', () => {
  it('converts mm to cm, m, and in accurately', () => {
    expect(fromMm(100, 'mm')).toBe(100);
    expect(fromMm(100, 'cm')).toBe(10);
    expect(fromMm(1000, 'm')).toBe(1);
    expect(fromMm(25.4, 'in')).toBeCloseTo(1, 6);
  });

  it('converts cm, m, and in back to mm', () => {
    expect(toMm(10, 'cm')).toBe(100);
    expect(toMm(1.5, 'm')).toBe(1500);
    expect(toMm(2, 'in')).toBeCloseTo(50.8, 6);
  });

  it('formats dimensions with unit suffixes and numeric strings', () => {
    expect(formatDimension(120, 'mm')).toBe('120.00 mm');
    expect(formatDimension(25.4, 'in')).toBe('1.000 in');
    expect(formatDimensionNumber(120, 'cm')).toBe('12');
  });

  it('formats scale factors and byte sizes', () => {
    expect(formatScaleFactor(1.5)).toBe('1.500x');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');
  });
});
