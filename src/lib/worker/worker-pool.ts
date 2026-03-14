/**
 * WorkerPool — manages a bounded pool of conversion Web Workers.
 *
 * Workers are created lazily up to maxWorkers. When all workers are busy
 * a job is queued and dispatched as soon as a worker becomes free.
 * ArrayBuffers are transferred (not copied) into the worker.
 *
 * Usage:
 *   import { workerPool } from "@/lib/worker/worker-pool";
 *   const blob = await workerPool.convert(file, "jpeg", "webp", 85);
 */

import type { ConvertRequest, WorkerOutMessage } from "./convert-worker";

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface WorkerEntry {
  worker: Worker;
  busy: boolean;
}

interface QueuedJob {
  fileBuffer: ArrayBuffer;
  sourceFormat: string;
  targetFormat: string;
  quality: number;
  resolve: (blob: Blob) => void;
  reject: (err: Error) => void;
}

// ---------------------------------------------------------------------------
// WorkerPool class
// ---------------------------------------------------------------------------

export class WorkerPool {
  readonly maxWorkers: number;
  private readonly workers: WorkerEntry[] = [];
  private readonly queue: QueuedJob[] = [];

  constructor() {
    this.maxWorkers = Math.min(
      typeof navigator !== "undefined"
        ? (navigator.hardwareConcurrency ?? 4)
        : 4,
      8,
    );
  }

  /**
   * Converts a file to the target format.
   *
   * Reads the file as an ArrayBuffer, finds or creates a free Worker,
   * and returns a Promise that resolves with the encoded Blob.
   * Jobs are queued when all Workers are busy.
   */
  async convert(
    file: File,
    sourceFormat: string,
    targetFormat: string,
    quality: number,
  ): Promise<Blob> {
    // Read before entering the Promise constructor so any File API errors
    // reject the returned Promise naturally (async throws propagate).
    const fileBuffer = await file.arrayBuffer();

    return new Promise<Blob>((resolve, reject) => {
      const job: QueuedJob = {
        fileBuffer,
        sourceFormat,
        targetFormat,
        quality,
        resolve,
        reject,
      };

      const freeEntry = this.workers.find((e) => !e.busy);

      if (freeEntry) {
        // Re-use an idle worker
        this.runJob(freeEntry, job);
      } else if (this.workers.length < this.maxWorkers) {
        // Spawn a new worker (we still have capacity)
        this.runJob(this.spawnWorker(), job);
      } else {
        // All workers busy — enqueue for the next available slot
        this.queue.push(job);
      }
    });
  }

  /**
   * Terminates all workers and clears the queue.
   * Any pending jobs will be silently dropped.
   */
  terminate(): void {
    for (const { worker } of this.workers) {
      worker.terminate();
    }
    this.workers.length = 0;
    this.queue.length = 0;
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private spawnWorker(): WorkerEntry {
    const worker = new Worker(
      new URL("./convert-worker.ts", import.meta.url),
      { type: "module" },
    );
    const entry: WorkerEntry = { worker, busy: false };
    this.workers.push(entry);
    return entry;
  }

  private runJob(entry: WorkerEntry, job: QueuedJob): void {
    entry.busy = true;

    const cleanup = () => {
      entry.worker.removeEventListener("message", onMessage);
      entry.worker.removeEventListener("error", onError);
      entry.busy = false;
      // Dispatch the next queued job to this now-free worker
      this.dequeue(entry);
    };

    const onMessage = (event: MessageEvent<WorkerOutMessage>) => {
      cleanup();
      if (event.data.type === "result") {
        job.resolve(event.data.blob);
      } else {
        job.reject(new Error(event.data.message));
      }
    };

    const onError = (event: ErrorEvent) => {
      cleanup();
      job.reject(
        new Error(event.message || "Conversion worker crashed unexpectedly"),
      );
    };

    entry.worker.addEventListener("message", onMessage);
    entry.worker.addEventListener("error", onError);

    const request: ConvertRequest = {
      type: "convert",
      fileBuffer: job.fileBuffer,
      sourceFormat: job.sourceFormat,
      targetFormat: job.targetFormat,
      quality: job.quality,
    };

    // Transfer the ArrayBuffer to the worker with zero-copy
    entry.worker.postMessage(request, [job.fileBuffer]);
  }

  private dequeue(entry: WorkerEntry): void {
    const next = this.queue.shift();
    if (next) this.runJob(entry, next);
  }
}

// ---------------------------------------------------------------------------
// Singleton instance
// ---------------------------------------------------------------------------

// Lazily created so the class body (which reads navigator.hardwareConcurrency)
// is never evaluated during SSR — only when first accessed from client code.
let _instance: WorkerPool | null = null;

export const workerPool: WorkerPool = new Proxy({} as WorkerPool, {
  get(_target, prop) {
    if (!_instance) _instance = new WorkerPool();
    return (_instance as unknown as Record<string | symbol, unknown>)[prop];
  },
});
