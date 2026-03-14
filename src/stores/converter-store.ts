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
  targetFormat: string;
  quality: number;
}

interface ConverterActions {
  addJobs: (files: File[]) => void;
  removeJob: (id: string) => void;
  updateJob: (id: string, patch: Partial<ConversionJob>) => void;
  setTargetFormat: (format: string) => void;
  setQuality: (quality: number) => void;
  clearCompleted: () => void;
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
  targetFormat: DEFAULT_FORMAT,
  quality: DEFAULT_QUALITY,

  addJobs: (files) => {
    const { targetFormat, quality } = get();
    const newJobs: ConversionJob[] = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      fileName: file.name,
      fileSize: file.size,
      sourceFormat: deriveSourceFormat(file),
      targetFormat,
      quality,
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

  setTargetFormat: (format) => set({ targetFormat: format }),

  setQuality: (quality) => set({ quality }),

  clearCompleted: () =>
    set((state) => ({
      jobs: state.jobs.filter((j) => j.status !== "done" && j.status !== "error"),
    })),
}));
