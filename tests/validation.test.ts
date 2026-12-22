import { describe, expect, it } from 'vitest';
import {
  MAX_STEP_FILE_BYTES,
  hasStepMagicHeader,
  isStepExtension,
  isValidScaleFactor,
  validateStepFileMeta,
  validateTargetDimension,
} from '../src/utils/validation';

describe('validation utility', () => {
  it('validates .step and .stp extensions case-insensitively', () => {
    expect(isStepExtension('bracket.step')).toBe(true);
    expect(isStepExtension('BRACKET.STP')).toBe(true);
    expect(isStepExtension('model.stl')).toBe(false);
    expect(isStepExtension('model.obj')).toBe(false);
  });

  it('validates file metadata size and extension bounds', () => {
    expect(validateStepFileMeta({ name: 'part.step', size: 1024 }).valid).toBe(true);
    expect(validateStepFileMeta({ name: 'part.stl', size: 1024 }).valid).toBe(false);
    expect(validateStepFileMeta({ name: 'part.step', size: 0 }).valid).toBe(false);
    expect(
      validateStepFileMeta({ name: 'part.step', size: MAX_STEP_FILE_BYTES + 1 }).valid,
    ).toBe(false);
  });

  it('validates ISO-10303-21; magic header', () => {
    const validBuf = new TextEncoder().encode('ISO-10303-21;\nHEADER;').buffer;
    const bomBuf = new TextEncoder().encode('\uFEFF  ISO-10303-21;\nHEADER;').buffer;
    const invalidBuf = new TextEncoder().encode('solid cube\nendsolid').buffer;

    expect(hasStepMagicHeader(validBuf)).toBe(true);
    expect(hasStepMagicHeader(bomBuf)).toBe(true);
    expect(hasStepMagicHeader(invalidBuf)).toBe(false);
  });

  it('validates scale factor bounds [0.001, 1000]', () => {
    expect(isValidScaleFactor(1)).toBe(true);
    expect(isValidScaleFactor(0.001)).toBe(true);
    expect(isValidScaleFactor(1000)).toBe(true);
    expect(isValidScaleFactor(0.0005)).toBe(false);
    expect(isValidScaleFactor(1001)).toBe(false);
    expect(isValidScaleFactor(Number.NaN)).toBe(false);
  });

  it('validates target dimensions against original dimensions', () => {
    const ok = validateTargetDimension(200, 100);
    expect(ok.valid).toBe(true);
    expect(ok.scale).toBe(2);

    expect(validateTargetDimension(-5, 100).valid).toBe(false);
    expect(validateTargetDimension(200000, 100).valid).toBe(false);
  });
});
