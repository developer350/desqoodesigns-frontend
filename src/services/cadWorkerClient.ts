import type {
  CadWorkerRequest,
  CadWorkerResponse,
  CadWorkerSuccessMap,
} from '../types/cadWorker';

export type WorkerProgressCallback = (stage: string, percent: number) => void;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

interface PendingRequest<T> {
  type: CadWorkerRequest['type'];
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_TIMEOUT_MS = 120_000; // 2 minutes for large STEP files

export class CadWorkerError extends Error {
  public readonly code: string;
  public readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'CadWorkerError';
    this.code = code;
    this.details = details;
  }
}

export class CadWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingRequest<unknown>>();
  private initPromise: Promise<CadWorkerSuccessMap['INIT']> | null = null;
  private progressListeners = new Set<WorkerProgressCallback>();
  private counter = 0;

  public onProgress(listener: WorkerProgressCallback): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  private ensureWorker(): Worker {
    if (this.worker) {
      return this.worker;
    }

    const worker = new Worker(new URL('../workers/cad.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<CadWorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'PROGRESS') {
        for (const listener of this.progressListeners) {
          listener(msg.stage, msg.percent);
        }
        return;
      }

      const pending = this.pending.get(msg.id);
      if (!pending) return;

      clearTimeout(pending.timer);
      this.pending.delete(msg.id);

      if (msg.ok) {
        pending.resolve(msg.data);
      } else {
        pending.reject(
          new CadWorkerError(msg.error.code, msg.error.message, msg.error.details),
        );
      }
    };

    worker.onerror = (event: ErrorEvent) => {
      const err = new CadWorkerError(
        'WORKER_CRASH',
        event.message || 'CAD Web Worker encountered an unexpected error.',
      );
      this.rejectAllPending(err);
      this.resetWorker();
    };

    this.worker = worker;
    return worker;
  }

  private rejectAllPending(err: Error): void {
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(err);
    }
    this.pending.clear();
  }

  private resetWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.initPromise = null;
  }

  private send<K extends keyof CadWorkerSuccessMap>(
    request: DistributiveOmit<Extract<CadWorkerRequest, { type: K }>, 'id'>,
    transfer: Transferable[] = [],
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<CadWorkerSuccessMap[K]> {
    const worker = this.ensureWorker();
    const id = `cad_req_${++this.counter}_${Date.now()}`;
    const fullRequest = { ...request, id } as CadWorkerRequest;

    return new Promise<CadWorkerSuccessMap[K]>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new CadWorkerError(
            'WORKER_TIMEOUT',
            `CAD operation "${request.type}" timed out after ${Math.round(timeoutMs / 1000)}s.`,
          ),
        );
      }, timeoutMs);

      this.pending.set(id, {
        type: request.type,
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });

      worker.postMessage(fullRequest, transfer);
    });
  }

  public async init(): Promise<CadWorkerSuccessMap['INIT']> {
    if (this.initPromise) {
      return this.initPromise;
    }

    const promise = this.send<'INIT'>({ type: 'INIT' }).catch((err) => {
      this.initPromise = null;
      throw err;
    });
    this.initPromise = promise;

    return promise;
  }

  public async importStep(
    buffer: ArrayBuffer,
    filename: string,
  ): Promise<CadWorkerSuccessMap['IMPORT_STEP']> {
    await this.init();
    // Copy buffer so the caller retains ownership if needed (e.g. stepFileCache)
    const transferableBuffer = buffer.slice(0);
    return this.send<'IMPORT_STEP'>(
      {
        type: 'IMPORT_STEP',
        payload: { buffer: transferableBuffer, filename },
      },
      [transferableBuffer],
    );
  }

  public async applyTransform(
    payload: Extract<CadWorkerRequest, { type: 'APPLY_TRANSFORM' }>['payload'],
  ): Promise<CadWorkerSuccessMap['APPLY_TRANSFORM']> {
    await this.init();
    return this.send<'APPLY_TRANSFORM'>({
      type: 'APPLY_TRANSFORM',
      payload,
    });
  }

  public async resetToOriginal(): Promise<CadWorkerSuccessMap['RESET_TO_ORIGINAL']> {
    await this.init();
    return this.send<'RESET_TO_ORIGINAL'>({ type: 'RESET_TO_ORIGINAL' });
  }

  public async exportStep(filename: string): Promise<CadWorkerSuccessMap['EXPORT_STEP']> {
    await this.init();
    return this.send<'EXPORT_STEP'>({
      type: 'EXPORT_STEP',
      payload: { filename },
    });
  }

  public async dispose(): Promise<void> {
    if (!this.worker) return;
    try {
      await this.send<'DISPOSE'>({ type: 'DISPOSE' }, [], 5000);
    } catch {
      // Ignore errors during disposal
    } finally {
      this.rejectAllPending(new CadWorkerError('WORKER_DISPOSED', 'CAD worker disposed.'));
      this.resetWorker();
    }
  }
}

export const cadWorkerClient = new CadWorkerClient();
