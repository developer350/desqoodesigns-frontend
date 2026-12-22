/**
 * Non-reactive in-memory cache holding the original imported STEP ArrayBuffer
 * so large binary CAD files are not stored inside Zustand reactive state.
 */
interface CachedStepEntry {
  filename: string;
  sizeBytes: number;
  buffer: ArrayBuffer;
  cachedAt: number;
}

const stepCache = new Map<string, CachedStepEntry>();

export const stepFileCache = {
  set(key: string, entry: Omit<CachedStepEntry, 'cachedAt'>): void {
    stepCache.set(key, {
      ...entry,
      cachedAt: Date.now(),
    });
  },

  get(key: string): CachedStepEntry | undefined {
    return stepCache.get(key);
  },

  delete(key: string): void {
    stepCache.delete(key);
  },

  clear(): void {
    stepCache.clear();
  },
};
