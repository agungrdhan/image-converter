import { create } from "zustand";

export type ConversionStatus = "queued" | "processing" | "done" | "error";
export type CompressionMode  = "quality" | "targetSize";

export type ProcessingPhase = "decoding" | "encoding" | "optimizing";

/** The four user-facing conversion settings that exist both per-job and as global defaults. */
export interface GlobalSettings {
  targetFormat:    string;
  quality:         number;
  compressionMode: CompressionMode;
  targetSizeKB:    number | null;
}

export interface ConversionJob {
  id: string;
  file: File;
  fileName: string;
  fileSize: number;
  sourceFormat: string;
  targetFormat: string;
  /** Encoding quality (1–100). In targetSize mode this is filled in after
   *  conversion with the quality the binary search settled on. */
  quality: number;
  compressionMode: CompressionMode;
  /** Target output size in KB. Only relevant when compressionMode is 'targetSize'. */
  targetSizeKB: number | null;
  /** True when the user has manually changed per-job settings, preventing
   *  global-default propagation from overwriting those choices. */
  isOverridden: boolean;
  status: ConversionStatus;
  progress: number;
  outputBlob: Blob | null;
  outputSize: number | null;
  errorMessage: string | null;
  /** Number of encode passes the binary search ran (targetSize mode only). */
  optimizationAttempts: number | null;
  /** True when even quality=1 produced output exceeding the target size. */
  targetImpossible: boolean;
  /** True when the source file was already within the target size — binary
   *  search was skipped and a single max-quality encode was used instead. */
  alreadyUnderTarget: boolean;
  /** Current phase while status is 'processing'. */
  processingPhase: ProcessingPhase | null;
  /** Current encode pass number (target-size mode binary search). */
  processingPass: number | null;
  /** Unix timestamp (ms) when processing started, for elapsed timer. */
  processingStartedAt: number | null;
}

interface ConverterState {
  jobs: ConversionJob[];
  /** Jobs staged for deletion during the undo window after "Clear All" in ConvertedSection. */
  pendingClear: ConversionJob[];
  /** Queued jobs staged for deletion during the undo window after "Clear All" in QueueSection. */
  pendingQueueClear: ConversionJob[];
  defaultTargetFormat:    string;
  defaultQuality:         number;
  defaultCompressionMode: CompressionMode;
  defaultTargetSizeKB:    number | null;
}

type JobSettings = Partial<GlobalSettings>;

interface ConverterActions {
  /**
   * Adds new jobs up to the MAX_QUEUE_SIZE limit.
   * Returns the number of files that were rejected because the queue was full.
   */
  addJobs: (files: File[]) => number;
  removeJob: (id: string) => void;
  updateJob: (id: string, patch: Partial<ConversionJob>) => void;
  /** Applies per-job setting overrides and marks the job as overridden. */
  updateJobSettings: (id: string, settings: JobSettings) => void;
  /** Resets a job's settings back to the current global defaults and clears its override flag. */
  resetJobToDefaults: (id: string) => void;

  // ── Global default setters ──────────────────────────────────────────────
  // Each setter updates the stored default AND propagates to all queued jobs
  // where isOverridden is false, keeping them in sync.
  setTargetFormat:    (format: string) => void;
  setQuality:         (quality: number) => void;
  setCompressionMode: (mode: CompressionMode) => void;
  setTargetSizeKB:    (kb: number | null) => void;

  // ── Bulk settings actions ───────────────────────────────────────────────
  /**
   * Updates all four global defaults to `settings` and propagates to every
   * queued job that has NOT been manually overridden. Overridden jobs are
   * left untouched.
   */
  applyAsNewDefault: (settings: GlobalSettings) => void;
  /**
   * Writes `settings` to every queued job regardless of override status,
   * clears all their isOverridden flags, and updates the global defaults.
   * Use this as a "force-apply to everything" action.
   */
  applyToAllOverridden: (settings: GlobalSettings) => void;

  // ── Derived query ───────────────────────────────────────────────────────
  /** Returns the number of currently queued jobs that have been manually overridden. */
  getOverrideCount: () => number;

  // ── Clear / undo ────────────────────────────────────────────────────────
  /** Moves completed/errored jobs to pendingClear (shows undo toast). */
  clearCompleted: () => void;
  /** Restores jobs from pendingClear back into the main list. */
  undoClear: () => void;
  /** Permanently discards pendingClear (called when the undo window expires). */
  commitClear: () => void;
  /** Moves queued jobs to pendingQueueClear (shows undo toast). */
  clearQueued: () => void;
  /** Restores jobs from pendingQueueClear back into the main list. */
  undoQueueClear: () => void;
  /** Permanently discards pendingQueueClear (called when the undo window expires). */
  commitQueueClear: () => void;

  reconvertJob: (id: string) => void;
  moveToQueue:  (id: string) => void;
}

type ConverterStore = ConverterState & ConverterActions;

// ---------------------------------------------------------------------------
// Initial defaults & limits
// ---------------------------------------------------------------------------

/** Hard cap on the number of active (queued + processing) jobs at any time. */
export const MAX_QUEUE_SIZE = 20;

const DEFAULT_QUALITY:          number          = 85;
const DEFAULT_FORMAT:           string          = "webp";
const DEFAULT_COMPRESSION_MODE: CompressionMode = "quality";
const DEFAULT_TARGET_SIZE_KB:   number | null   = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function deriveSourceFormat(file: File): string {
  const mime = file.type;
  if (mime) return mime.replace("image/", "");
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext ?? "unknown";
}

/** Apply a GlobalSettings object to a job (without touching isOverridden). */
function applySettings(job: ConversionJob, s: GlobalSettings): ConversionJob {
  return {
    ...job,
    targetFormat:    s.targetFormat,
    quality:         s.quality,
    compressionMode: s.compressionMode,
    targetSizeKB:    s.targetSizeKB,
  };
}

/** Extracts the four default fields from state into a GlobalSettings object. */
function defaultsFromState(state: ConverterState): GlobalSettings {
  return {
    targetFormat:    state.defaultTargetFormat,
    quality:         state.defaultQuality,
    compressionMode: state.defaultCompressionMode,
    targetSizeKB:    state.defaultTargetSizeKB,
  };
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useConverterStore = create<ConverterStore>((set, get) => ({
  jobs:                   [],
  pendingClear:           [],
  pendingQueueClear:      [],
  defaultTargetFormat:    DEFAULT_FORMAT,
  defaultQuality:         DEFAULT_QUALITY,
  defaultCompressionMode: DEFAULT_COMPRESSION_MODE,
  defaultTargetSizeKB:    DEFAULT_TARGET_SIZE_KB,

  // ── Job creation ──────────────────────────────────────────────────────────

  addJobs: (files) => {
    const state = get();
    const {
      defaultTargetFormat,
      defaultQuality,
      defaultCompressionMode,
      defaultTargetSizeKB,
    } = state;

    // Count currently active (queued + processing) jobs and enforce the cap
    const activeCount  = state.jobs.filter(
      (j) => j.status === "queued" || j.status === "processing",
    ).length;
    const slotsAvailable = Math.max(0, MAX_QUEUE_SIZE - activeCount);
    const filesToAdd     = files.slice(0, slotsAvailable);
    const rejectedCount  = files.length - filesToAdd.length;

    if (filesToAdd.length === 0) return rejectedCount;

    const newJobs: ConversionJob[] = filesToAdd.map((file) => ({
      id:                   crypto.randomUUID(),
      file,
      fileName:             file.name,
      fileSize:             file.size,
      sourceFormat:         deriveSourceFormat(file),
      targetFormat:         defaultTargetFormat,
      quality:              defaultQuality,
      compressionMode:      defaultCompressionMode,
      targetSizeKB:         defaultTargetSizeKB,
      isOverridden:         false,
      status:               "queued",
      progress:             0,
      outputBlob:           null,
      outputSize:           null,
      errorMessage:         null,
      optimizationAttempts: null,
      targetImpossible:     false,
      alreadyUnderTarget:   false,
      processingPhase:      null,
      processingPass:       null,
      processingStartedAt:  null,
    }));

    set((s) => ({ jobs: [...s.jobs, ...newJobs] }));
    return rejectedCount;
  },

  // ── Job mutations ─────────────────────────────────────────────────────────

  removeJob: (id) =>
    set((state) => ({ jobs: state.jobs.filter((j) => j.id !== id) })),

  updateJob: (id, patch) =>
    set((state) => ({
      jobs: state.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)),
    })),

  updateJobSettings: (id, settings) =>
    set((state) => ({
      jobs: state.jobs.map((j) =>
        j.id === id ? { ...j, ...settings, isOverridden: true } : j,
      ),
    })),

  resetJobToDefaults: (id) =>
    set((state) => {
      const defaults = defaultsFromState(state);
      return {
        jobs: state.jobs.map((j) =>
          j.id === id
            ? { ...applySettings(j, defaults), isOverridden: false }
            : j,
        ),
      };
    }),

  // ── Global default setters (propagate to non-overridden queued jobs) ──────

  setTargetFormat: (format) =>
    set((state) => ({
      defaultTargetFormat: format,
      jobs: state.jobs.map((j) =>
        j.status === "queued" && !j.isOverridden
          ? { ...j, targetFormat: format }
          : j,
      ),
    })),

  setQuality: (quality) =>
    set((state) => ({
      defaultQuality: quality,
      jobs: state.jobs.map((j) =>
        j.status === "queued" && !j.isOverridden ? { ...j, quality } : j,
      ),
    })),

  setCompressionMode: (mode) =>
    set((state) => ({
      defaultCompressionMode: mode,
      jobs: state.jobs.map((j) =>
        j.status === "queued" && !j.isOverridden
          ? {
              ...j,
              compressionMode: mode,
              // Keep quality and targetSizeKB consistent with the paired default
              quality:      state.defaultQuality,
              targetSizeKB: state.defaultTargetSizeKB,
            }
          : j,
      ),
    })),

  setTargetSizeKB: (kb) =>
    set((state) => ({
      defaultTargetSizeKB: kb,
      jobs: state.jobs.map((j) =>
        j.status === "queued" && !j.isOverridden ? { ...j, targetSizeKB: kb } : j,
      ),
    })),

  // ── Bulk settings actions ─────────────────────────────────────────────────

  applyAsNewDefault: (settings) =>
    set((state) => ({
      defaultTargetFormat:    settings.targetFormat,
      defaultQuality:         settings.quality,
      defaultCompressionMode: settings.compressionMode,
      defaultTargetSizeKB:    settings.targetSizeKB,
      jobs: state.jobs.map((j) =>
        j.status === "queued" && !j.isOverridden
          ? applySettings(j, settings)
          : j,
      ),
    })),

  applyToAllOverridden: (settings) =>
    set((state) => ({
      defaultTargetFormat:    settings.targetFormat,
      defaultQuality:         settings.quality,
      defaultCompressionMode: settings.compressionMode,
      defaultTargetSizeKB:    settings.targetSizeKB,
      jobs: state.jobs.map((j) =>
        j.status === "queued"
          ? { ...applySettings(j, settings), isOverridden: false }
          : j,
      ),
    })),

  // ── Derived query ─────────────────────────────────────────────────────────

  getOverrideCount: () =>
    get().jobs.filter((j) => j.status === "queued" && j.isOverridden).length,

  // ── Clear / undo ──────────────────────────────────────────────────────────

  clearCompleted: () =>
    set((state) => {
      const toStage = state.jobs.filter(
        (j) => j.status === "done" || j.status === "error",
      );
      return {
        jobs:         state.jobs.filter((j) => j.status !== "done" && j.status !== "error"),
        pendingClear: toStage,
      };
    }),

  undoClear: () =>
    set((state) => ({
      jobs:         [...state.jobs, ...state.pendingClear],
      pendingClear: [],
    })),

  commitClear: () => set({ pendingClear: [] }),

  clearQueued: () =>
    set((state) => {
      const toStage = state.jobs.filter((j) => j.status === "queued");
      return {
        jobs:              state.jobs.filter((j) => j.status !== "queued"),
        pendingQueueClear: toStage,
      };
    }),

  undoQueueClear: () =>
    set((state) => ({
      jobs:              [...state.jobs, ...state.pendingQueueClear],
      pendingQueueClear: [],
    })),

  commitQueueClear: () => set({ pendingQueueClear: [] }),

  // ── Reconvert ─────────────────────────────────────────────────────────────

  reconvertJob: (id) =>
    set((state) => ({
      jobs: state.jobs.map((j) =>
        j.id === id
          ? {
              ...j,
              status:               "queued",
              progress:             0,
              outputBlob:           null,
              outputSize:           null,
              errorMessage:         null,
              optimizationAttempts: null,
              targetImpossible:     false,
              alreadyUnderTarget:   false,
              processingPhase:      null,
              processingPass:       null,
              processingStartedAt:  null,
            }
          : j,
      ),
    })),

  moveToQueue: (id) => get().reconvertJob(id),
}));
