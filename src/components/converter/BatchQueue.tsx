"use client";

import { saveAs } from "file-saver";
import JSZip from "jszip";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { ArrowRight, CheckCircle2, Loader2, XCircle, Circle, X } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { useConverterStore, type ConversionJob } from "@/stores/converter-store";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function truncate(name: string, max = 24): string {
  if (name.length <= max) return name;
  const ext = name.lastIndexOf(".");
  if (ext > 0) {
    const base = name.slice(0, ext);
    const extension = name.slice(ext);
    const allowed = max - extension.length - 1;
    return `${base.slice(0, allowed)}…${extension}`;
  }
  return `${name.slice(0, max - 1)}…`;
}

function compressionRatio(original: number, output: number): string {
  const pct = ((1 - output / original) * 100).toFixed(1);
  return Number(pct) >= 0 ? `-${pct}%` : `+${Math.abs(Number(pct))}%`;
}

// ---------------------------------------------------------------------------
// Status indicator
// ---------------------------------------------------------------------------

function StatusIndicator({ status }: { status: ConversionJob["status"] }) {
  if (status === "queued")
    return <Circle className="size-4 text-zinc-500" />;

  if (status === "processing")
    return (
      <Loader2 className="size-4 animate-spin" style={{ color: "#6C5CE7" }} />
    );

  if (status === "done")
    return <CheckCircle2 className="size-4" style={{ color: "#00B894" }} />;

  return <XCircle className="size-4" style={{ color: "#E17055" }} />;
}

// ---------------------------------------------------------------------------
// Job card
// ---------------------------------------------------------------------------

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.25, ease: "easeOut" as const },
  }),
  exit: { opacity: 0, y: -10, transition: { duration: 0.18 } },
};

function JobCard({ job, index }: { job: ConversionJob; index: number }) {
  const removeJob = useConverterStore((s) => s.removeJob);
  const ratio =
    job.status === "done" && job.outputSize != null
      ? compressionRatio(job.fileSize, job.outputSize)
      : null;

  return (
    <motion.div
      layout
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="flex items-center gap-3 rounded-xl px-4 py-3"
      style={{
        backgroundColor: "#1A1A2E",
        border: "1px solid #2D2D44",
      }}
    >
      {/* Status */}
      <StatusIndicator status={job.status} />

      {/* File info */}
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-sm font-medium"
          style={{ color: "#F8F9FD" }}
          title={job.fileName}
        >
          {truncate(job.fileName)}
        </p>

        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
          <Badge label={job.sourceFormat} />
          <ArrowRight className="size-3 shrink-0" style={{ color: "#A0A0B0" }} />
          <Badge label={job.targetFormat} />
          <span style={{ color: "#A0A0B0" }}>{formatBytes(job.fileSize)}</span>

          {job.status === "done" && job.outputSize != null && (
            <>
              <span style={{ color: "#A0A0B0" }}>→</span>
              <span style={{ color: "#A0A0B0" }}>{formatBytes(job.outputSize)}</span>
              <span
                className="font-semibold"
                style={{
                  color: Number(ratio?.replace(/[+-]|%/g, "")) >= 0 && ratio?.startsWith("-")
                    ? "#00B894"
                    : "#E17055",
                }}
              >
                {ratio}
              </span>
            </>
          )}

          {job.status === "error" && job.errorMessage && (
            <span style={{ color: "#E17055" }} className="truncate">
              {job.errorMessage}
            </span>
          )}

          {job.status === "processing" && (
            <span style={{ color: "#A0A0B0" }}>{job.progress}%</span>
          )}
        </div>
      </div>

      {/* Remove button */}
      <button
        type="button"
        onClick={() => removeJob(job.id)}
        className="shrink-0 rounded p-1 transition-colors hover:bg-white/5"
        aria-label="Remove"
      >
        <X className="size-3.5" style={{ color: "#A0A0B0" }} />
      </button>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// BatchQueue
// ---------------------------------------------------------------------------

export default function BatchQueue() {
  const jobs = useConverterStore((s) => s.jobs);
  const clearCompleted = useConverterStore((s) => s.clearCompleted);

  const doneJobs = jobs.filter((j) => j.status === "done" && j.outputBlob);
  const hasCompleted = jobs.some(
    (j) => j.status === "done" || j.status === "error",
  );

  async function handleDownloadAll() {
    if (doneJobs.length === 1) {
      const job = doneJobs[0];
      saveAs(job.outputBlob!, `${job.fileName.replace(/\.[^.]+$/, "")}.${job.targetFormat}`);
      return;
    }
    const zip = new JSZip();
    doneJobs.forEach((job) => {
      const name = `${job.fileName.replace(/\.[^.]+$/, "")}.${job.targetFormat}`;
      zip.file(name, job.outputBlob!);
    });
    const blob = await zip.generateAsync({ type: "blob" });
    saveAs(blob, "converted-images.zip");
  }

  if (jobs.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: "#A0A0B0" }}>
          Queue ({jobs.length})
        </span>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={clearCompleted}
            disabled={!hasCompleted}
          >
            Clear completed
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleDownloadAll}
            disabled={doneJobs.length === 0}
          >
            {doneJobs.length > 1 ? `Download All (${doneJobs.length})` : "Download"}
          </Button>
        </div>
      </div>

      {/* Cards */}
      <div className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {jobs.map((job, i) => (
            <JobCard key={job.id} job={job} index={i} />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
