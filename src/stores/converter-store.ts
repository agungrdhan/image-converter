import { create } from "zustand";

export type ConversionStatus = "queued" | "processing" | "done" | "error";

export interface ConversionJob {
  id: string;
  file: File;
  fileName: string;
  fileSize: number;
  sourceFormat: string;
  targetFormat: string;
  quality: number;
  status: ConversionStatus;
  progress: number;
  outputBlob: Blob | null;
  outputSize: number | null;
  errorMessage: string | null;
}

interface ConverterState {
  jobs: ConversionJob[];
  defaultTargetFormat: string;
  defaultQuality: number;
}

interface ConverterActions {
  addJobs: (files: File[]) => void;
  removeJob: (id: string) => void;
  updateJob: (id: string, patch: Partial<ConversionJob>) => void;
  updateJobSettings: (
    id: string,
    settings: Partial<{ targetFormat: string; quality: number }>
  ) => void;
  setTargetFormat: (format: string) => void;
  setQuality: (quality: number) => void;
  clearCompleted: () => void;
  reconvertJob: (id: string) => void;
  moveToQueue: (id: string) => void;
}

type ConverterStore = ConverterState & ConverterActions;

const DEFAULT_QUALITY = 85;
const DEFAULT_FORMAT = "webp";

function deriveSourceFormat(file: File): string {
  const mime = file.type;
  if (mime) return mime.replace("image/", "");
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext ?? "unknown";
}

export const useConverterStore = create<ConverterStore>((set, get) => ({
  jobs: [],
  defaultTargetFormat: DEFAULT_FORMAT,
  defaultQuality: DEFAULT_QUALITY,

  addJobs: (files) => {
    const { defaultTargetFormat, defaultQuality } = get();
    const newJobs: ConversionJob[] = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      fileName: file.name,
      fileSize: file.size,
      sourceFormat: deriveSourceFormat(file),
      targetFormat: defaultTargetFormat,
      quality: defaultQuality,
      status: "queued",
      progress: 0,
      outputBlob: null,
      outputSize: null,
      errorMessage: null,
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

  setTargetFormat: (format) => set({ defaultTargetFormat: format }),

  setQuality: (quality) => set({ defaultQuality: quality }),

  clearCompleted: () =>
    set((state) => ({
      jobs: state.jobs.filter((j) => j.status !== "done" && j.status !== "error"),
    })),

  reconvertJob: (id) =>
    set((state) => ({
      jobs: state.jobs.map((j) =>
        j.id === id
          ? { ...j, status: "queued", progress: 0, outputBlob: null, outputSize: null, errorMessage: null }
          : j
      ),
    })),

  moveToQueue: (id) => get().reconvertJob(id),
}));
