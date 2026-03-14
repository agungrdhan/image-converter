import { create } from "zustand";

export type ConversionStatus = "queued" | "processing" | "done" | "error";
export type CompressionMode  = "quality" | "targetSize";

export type ProcessingPhase = "decoding" | "encoding" | "optimizing";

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
  /** Jobs staged for deletion during the undo window after "Clear All". */
  pendingClear: ConversionJob[];
  defaultTargetFormat: string;
  defaultQuality: number;
  defaultCompressionMode: CompressionMode;
  defaultTargetSizeKB: number | null;
}

type JobSettings = Partial<{
  targetFormat: string;
  quality: number;
  compressionMode: CompressionMode;
  targetSizeKB: number | null;
}>;

interface ConverterActions {
  addJobs: (files: File[]) => void;
  removeJob: (id: string) => void;
  updateJob: (id: string, patch: Partial<ConversionJob>) => void;
  updateJobSettings: (id: string, settings: JobSettings) => void;
  setTargetFormat: (format: string) => void;
  setQuality: (quality: number) => void;
  setCompressionMode: (mode: CompressionMode) => void;
  setTargetSizeKB: (kb: number | null) => void;
  /** Moves completed/errored jobs to pendingClear (shows undo toast). */
  clearCompleted: () => void;
  /** Restores jobs from pendingClear back into the main list. */
  undoClear: () => void;
  /** Permanently discards pendingClear (called when the undo window expires). */
  commitClear: () => void;
  reconvertJob: (id: string) => void;
  moveToQueue: (id: string) => void;
}

type ConverterStore = ConverterState & ConverterActions;

const DEFAULT_QUALITY          = 85;
const DEFAULT_FORMAT           = "webp";
const DEFAULT_COMPRESSION_MODE = "quality" satisfies CompressionMode;
const DEFAULT_TARGET_SIZE_KB   = null;

function deriveSourceFormat(file: File): string {
  const mime = file.type;
  if (mime) return mime.replace("image/", "");
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext ?? "unknown";
}

export const useConverterStore = create<ConverterStore>((set, get) => ({
  jobs:                   [],
  pendingClear:           [],
  defaultTargetFormat:    DEFAULT_FORMAT,
  defaultQuality:         DEFAULT_QUALITY,
  defaultCompressionMode: DEFAULT_COMPRESSION_MODE,
  defaultTargetSizeKB:    DEFAULT_TARGET_SIZE_KB,

  addJobs: (files) => {
    const {
      defaultTargetFormat,
      defaultQuality,
      defaultCompressionMode,
      defaultTargetSizeKB,
    } = get();

    const newJobs: ConversionJob[] = files.map((file) => ({
      id:                   crypto.randomUUID(),
      file,
      fileName:             file.name,
      fileSize:             file.size,
      sourceFormat:         deriveSourceFormat(file),
      targetFormat:         defaultTargetFormat,
      quality:              defaultQuality,
      compressionMode:      defaultCompressionMode,
      targetSizeKB:         defaultTargetSizeKB,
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

    set((state) => ({ jobs: [...state.jobs, ...newJobs] }));
  },

  removeJob: (id) =>
    set((state) => ({ jobs: state.jobs.filter((j) => j.id !== id) })),

  updateJob: (id, patch) =>
    set((state) => ({
      jobs: state.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)),
    })),

  updateJobSettings: (id, settings) =>
    set((state) => ({
      jobs: state.jobs.map((j) => (j.id === id ? { ...j, ...settings } : j)),
    })),

  setTargetFormat:    (format) => set({ defaultTargetFormat: format }),
  setQuality:         (quality) => set({ defaultQuality: quality }),
  setCompressionMode: (mode) => set({ defaultCompressionMode: mode }),
  setTargetSizeKB:    (kb) => set({ defaultTargetSizeKB: kb }),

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
