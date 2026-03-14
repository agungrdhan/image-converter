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
 *   const result = await workerPool.convertTargetSize(file, "jpeg", "webp", 500 * 1024);
 */

import type {
  ConvertRequest,
  ConvertTargetSizeRequest,
  ConvertTargetSizeResult,
  ConvertProgressMessage,
  WorkerOutMessage,
} from "./convert-worker";
import type { TargetSizeResult } from "@/lib/utils/target-size-encoder";

export type ProgressCallback = (phase: ConvertProgressMessage["phase"], pass?: number) => void;

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface WorkerEntry {
  worker: Worker;
  busy: boolean;
}

interface QueuedConvertJob {
  kind: "convert";
  /** Store job ID — used for cancellation. */
  jobId?: string;
  fileBuffer: ArrayBuffer;
  sourceFormat: string;
  targetFormat: string;
  quality: number;
  resolve: (blob: Blob) => void;
  reject: (err: Error) => void;
  onProgress?: ProgressCallback;
}

interface QueuedTargetSizeJob {
  kind: "targetSize";
  /** Store job ID — used for cancellation. */
  jobId?: string;
  fileBuffer: ArrayBuffer;
  sourceFormat: string;
  targetFormat: string;
  targetSizeBytes: number;
  resolve: (result: TargetSizeResult) => void;
  reject: (err: Error) => void;
  onProgress?: ProgressCallback;
}

type QueuedJob = QueuedConvertJob | QueuedTargetSizeJob;

// ---------------------------------------------------------------------------
// WorkerPool class
// ---------------------------------------------------------------------------

export class WorkerPool {
  readonly maxWorkers: number;
  private readonly workers: WorkerEntry[] = [];
  private readonly queue: QueuedJob[]     = [];
  /** Maps store job ID → the running worker entry + its reject fn, for cancellation. */
  private readonly runningJobs = new Map<string, { entry: WorkerEntry; reject: (e: Error) => void }>();

  constructor() {
    this.maxWorkers = Math.min(
      typeof navigator !== "undefined"
        ? (navigator.hardwareConcurrency ?? 4)
        : 4,
      8,
    );
  }

  /**
   * Converts a file to the target format at a fixed quality level.
   * The optional onProgress callback is called with the current phase as the
   * worker reports it (decoding → encoding).
   */
  async convert(
    file: File,
    sourceFormat: string,
    targetFormat: string,
    quality: number,
    onProgress?: ProgressCallback,
    jobId?: string,
  ): Promise<Blob> {
    const fileBuffer = await file.arrayBuffer();

    return new Promise<Blob>((resolve, reject) => {
      const job: QueuedConvertJob = {
        kind: "convert",
        jobId,
        fileBuffer,
        sourceFormat,
        targetFormat,
        quality,
        resolve,
        reject,
        onProgress,
      };
      this.dispatch(job);
    });
  }

  /**
   * Converts a file to the target format using binary search to find the
   * highest quality that keeps the output under targetSizeBytes.
   * Returns the full TargetSizeResult including the quality chosen and
   * number of encode passes.
   * The optional onProgress callback receives each phase and pass number.
   */
  async convertTargetSize(
    file: File,
    sourceFormat: string,
    targetFormat: string,
    targetSizeBytes: number,
    onProgress?: ProgressCallback,
    jobId?: string,
  ): Promise<TargetSizeResult> {
    const fileBuffer = await file.arrayBuffer();

    return new Promise<TargetSizeResult>((resolve, reject) => {
      const job: QueuedTargetSizeJob = {
        kind: "targetSize",
        jobId,
        fileBuffer,
        sourceFormat,
        targetFormat,
        targetSizeBytes,
        resolve,
        reject,
        onProgress,
      };
      this.dispatch(job);
    });
  }

  /**
   * Cancels an in-progress or queued job by its store job ID.
   * Running workers are terminated immediately; the job's promise rejects
   * with an Error whose message is "cancelled".
   */
  cancel(jobId: string): void {
    // Not yet dispatched — remove from the internal queue.
    const queueIdx = this.queue.findIndex((j) => j.jobId === jobId);
    if (queueIdx >= 0) {
      const [job] = this.queue.splice(queueIdx, 1);
      job.reject(new Error("cancelled"));
      return;
    }

    // Currently running — terminate its dedicated worker.
    const running = this.runningJobs.get(jobId);
    if (!running) return;

    const { entry, reject } = running;
    this.runningJobs.delete(jobId);

    entry.worker.terminate();
    const idx = this.workers.indexOf(entry);
    if (idx >= 0) this.workers.splice(idx, 1);

    reject(new Error("cancelled"));

    // Give any waiting queue item a fresh worker.
    if (this.queue.length > 0) {
      this.runJob(this.spawnWorker(), this.queue.shift()!);
    }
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
    this.queue.length   = 0;
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private dispatch(job: QueuedJob): void {
    const freeEntry = this.workers.find((e) => !e.busy);

    if (freeEntry) {
      this.runJob(freeEntry, job);
    } else if (this.workers.length < this.maxWorkers) {
      this.runJob(this.spawnWorker(), job);
    } else {
      this.queue.push(job);
    }
  }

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

    if (job.jobId) {
      this.runningJobs.set(job.jobId, { entry, reject: job.reject });
    }

    const cleanup = () => {
      if (job.jobId) this.runningJobs.delete(job.jobId);
      entry.worker.removeEventListener("message", onMessage);
      entry.worker.removeEventListener("error", onError);
      entry.busy = false;
      this.dequeue(entry);
    };

    const onMessage = (event: MessageEvent<WorkerOutMessage>) => {
      const data = event.data;

      // Progress messages are intermediate — relay to caller without cleanup.
      if (data.type === "progress") {
        job.onProgress?.(data.phase, data.pass);
        return;
      }

      // All other message types are terminal — free the worker afterwards.
      cleanup();

      if (data.type === "error") {
        job.reject(new Error(data.message));
        return;
      }

      if (data.type === "result" && job.kind === "convert") {
        job.resolve(data.blob);
        return;
      }

      if (data.type === "targetSizeResult" && job.kind === "targetSize") {
        const r = data as ConvertTargetSizeResult;
        job.resolve({
          blob:             r.blob,
          quality:          r.quality,
          attempts:         r.attempts,
          targetImpossible: r.targetImpossible,
          losslessFormat:   r.losslessFormat,
        });
        return;
      }

      // Unexpected message shape — treat as error
      job.reject(new Error("Unexpected worker response"));
    };

    const onError = (event: ErrorEvent) => {
      cleanup();
      job.reject(new Error(event.message || "Conversion worker crashed unexpectedly"));
    };

    entry.worker.addEventListener("message", onMessage);
    entry.worker.addEventListener("error", onError);

    if (job.kind === "convert") {
      const request: ConvertRequest = {
        type:         "convert",
        fileBuffer:   job.fileBuffer,
        sourceFormat: job.sourceFormat,
        targetFormat: job.targetFormat,
        quality:      job.quality,
      };
      entry.worker.postMessage(request, [job.fileBuffer]);
    } else {
      const request: ConvertTargetSizeRequest = {
        type:            "convertTargetSize",
        fileBuffer:      job.fileBuffer,
        sourceFormat:    job.sourceFormat,
        targetFormat:    job.targetFormat,
        targetSizeBytes: job.targetSizeBytes,
      };
      entry.worker.postMessage(request, [job.fileBuffer]);
    }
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
