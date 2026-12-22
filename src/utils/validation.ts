export const MAX_STEP_FILE_BYTES = 50 * 1024 * 1024; // 50 MiB
export const STEP_MAGIC_HEADER = 'ISO-10303-21;';
export const MIN_SCALE_FACTOR = 0.001;
export const MAX_SCALE_FACTOR = 1000;

export interface StepFileValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validate filename has a .step or .stp extension.
 */
export function isStepExtension(filename: string): boolean {
  return /\.(step|stp)$/i.test(filename.trim());
}

/**
 * Validate raw STEP buffer starts with ISO-10303-21; (allowing leading whitespace/BOM).
 */
export function hasStepMagicHeader(buffer: ArrayBuffer): boolean {
  const slice = buffer.slice(0, 256);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const headerText = decoder.decode(slice).replace(/^\uFEFF/, '').trimStart();
  return headerText.startsWith(STEP_MAGIC_HEADER);
}

/**
 * Synchronous metadata validation for a File before reading its contents.
 */
export function validateStepFileMeta(file: { name: string; size: number }): StepFileValidationResult {
  if (!file.name.trim()) {
    return { valid: false, error: 'Filename is missing.' };
  }
  if (!isStepExtension(file.name)) {
    return { valid: false, error: 'Only .step and .stp CAD files are supported.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected STEP file is empty (0 bytes).' };
  }
  if (file.size > MAX_STEP_FILE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds the 50 MiB limit (${(file.size / (1024 * 1024)).toFixed(1)} MiB).`,
    };
  }
  return { valid: true };
}

/**
 * Full async validation of a File including ISO-10303-21; magic header inspection.
 */
export async function validateStepFile(file: File): Promise<StepFileValidationResult> {
  const metaCheck = validateStepFileMeta(file);
  if (!metaCheck.valid) {
    return metaCheck;
  }

  const headerSlice = await file.slice(0, 256).arrayBuffer();
  if (!hasStepMagicHeader(headerSlice)) {
    return {
      valid: false,
      error: 'Invalid STEP file header. File must begin with "ISO-10303-21;".',
    };
  }

  return { valid: true };
}

/**
 * Validate a downloaded STEP ArrayBuffer for size bounds and ISO-10303-21; magic header.
 */
export function validateStepBuffer(buffer: ArrayBuffer): StepFileValidationResult {
  if (buffer.byteLength <= 0) {
    return { valid: false, error: 'The downloaded STEP file is empty (0 bytes).' };
  }
  if (buffer.byteLength > MAX_STEP_FILE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds the 50 MiB limit (${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MiB).`,
    };
  }
  if (!hasStepMagicHeader(buffer)) {
    return {
      valid: false,
      error: 'Invalid STEP file header. File must begin with "ISO-10303-21;".',
    };
  }
  return { valid: true };
}

/**
 * Validate a scale factor is finite and within [0.001, 1000].
 */
export function isValidScaleFactor(scale: number): boolean {
  return (
    Number.isFinite(scale) &&
    scale >= MIN_SCALE_FACTOR &&
    scale <= MAX_SCALE_FACTOR
  );
}

/**
 * Validate target dimension in mm is positive, finite, and yields a valid scale factor.
 */
export function validateTargetDimension(
  targetMm: number,
  originalMm: number,
): { valid: boolean; scale: number; error?: string } {
  if (!Number.isFinite(targetMm) || targetMm <= 0) {
    return { valid: false, scale: 1, error: 'Dimension must be a positive number.' };
  }
  if (!Number.isFinite(originalMm) || originalMm <= 0) {
    return { valid: false, scale: 1, error: 'Original dimension is invalid.' };
  }
  const scale = targetMm / originalMm;
  if (!isValidScaleFactor(scale)) {
    return {
      valid: false,
      scale,
      error: `Scale factor (${scale.toFixed(4)}x) must be between ${MIN_SCALE_FACTOR}x and ${MAX_SCALE_FACTOR}x.`,
    };
  }
  return { valid: true, scale };
}
