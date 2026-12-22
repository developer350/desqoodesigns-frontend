import { describe, expect, it } from 'vitest';
import { generateExportFilename, sanitizeBaseName } from '../src/utils/filename';

describe('filename utility', () => {
  it('sanitizes unsafe characters and strips step extension', () => {
    expect(sanitizeBaseName('My Bracket (v2).step')).toBe('My_Bracket_v2');
    expect(sanitizeBaseName('   ')).toBe('cad_model');
  });

  it('generates safe export filenames with dimensions and optional version', () => {
    expect(
      generateExportFilename('mounting-plate.stp', {
        length: 120.04,
        depth: 80.5,
        height: 15,
      }),
    ).toBe('mounting-plate_120x80.5x15mm.step');

    expect(
      generateExportFilename(
        'gear housing.step',
        { length: 50, depth: 50, height: 25 },
        3,
      ),
    ).toBe('gear_housing_v3_50x50x25mm.step');
  });
});
