"use client";

import { saveAs } from "file-saver";
import JSZip from "jszip";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { ArrowRight, CheckCircle2, Download, RefreshCw } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { useConverterStore, type ConversionJob } from "@/stores/converter-store";
import {
  createDownloadUrl,
  formatFileSize,
  revokeDownloadUrl,
  truncateFileName,
} from "@/lib/utils/file-utils";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function compressionLabel(original: number, output: number): string {
  const delta = original - output;
  const pct   = Math.abs((delta / original) * 100).toFixed(0);
  return delta >= 0 ? `${pct}% smaller` : `${pct}% larger`;
}

function compressionColor(original: number, output: number): string {
  return output <= original ? "text-success" : "text-error";
}

function qualityTier(q: number): string {
  if (q >= 90) return "Excellent";
  if (q >= 75) return "High";
  if (q >= 50) return "Good";
  return "Compressed";
}

// ---------------------------------------------------------------------------
// Animation variants
// ---------------------------------------------------------------------------

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0,  transition: { duration: 0.22, ease: "easeOut" } },
  exit:   { opacity: 0, x: 16, transition: { duration: 0.16 } },
};

// ---------------------------------------------------------------------------
// ConvertedCard
// ---------------------------------------------------------------------------

function ConvertedCard({ job, index }: { job: ConversionJob; index: number }) {
  const removeJob    = useConverterStore((s) => s.removeJob);
  const reconvertJob = useConverterStore((s) => s.reconvertJob);

  const isDone  = job.status === "done";
  const isError = job.status === "error";

  function handleDownload() {
    if (!job.outputBlob) return;
    const url      = createDownloadUrl(job.outputBlob);
    const baseName = job.fileName.replace(/\.[^.]+$/, "");
    const anchor   = document.createElement("a");
    anchor.href     = url;
    anchor.download = `${baseName}.${job.targetFormat}`;
    anchor.click();
    setTimeout(() => revokeDownloadUrl(url), 1000);
  }

  return (
    <motion.div
      layout
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className={[
        "flex items-start gap-3 rounded-xl border bg-surface px-4 py-3",
        isError ? "border-error/30" : "border-surface-elevated",
      ].join(" ")}
    >
      {/* Info */}
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-sm font-medium leading-tight text-primary"
          title={job.fileName}
        >
          {truncateFileName(job.fileName)}
        </p>

        {/* Format row */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge label={job.sourceFormat} />
          <ArrowRight className="size-3 shrink-0 text-secondary" />
          <Badge label={job.targetFormat} />
        </div>

        {/* Size row — done only */}
        {isDone && job.outputSize != null && (
          <p className="mt-1.5 text-[11px] text-secondary">
            {formatFileSize(job.fileSize)}
            <span className="mx-1 text-secondary/50">→</span>
            {formatFileSize(job.outputSize)}
            <span className={["ml-1.5 font-semibold", compressionColor(job.fileSize, job.outputSize)].join(" ")}>
              · {compressionLabel(job.fileSize, job.outputSize)}
            </span>
          </p>
        )}

        {/* Target-size mode — auto quality result */}
        {isDone && job.compressionMode === "targetSize" && job.optimizationAttempts != null && (
          <div className="mt-1.5 flex flex-col gap-0.5">
            <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-secondary/70">
              <span>
                Auto quality:{" "}
                <span className="font-semibold text-accent">{job.quality}</span>
                <span className="ml-1 text-secondary/50">· {qualityTier(job.quality)}</span>
              </span>
              {!job.targetImpossible && (
                <span className="text-secondary/40">
                  · optimized in {job.optimizationAttempts}{" "}
                  {job.optimizationAttempts === 1 ? "pass" : "passes"}
                </span>
              )}
            </p>
            {job.targetImpossible && (
              <p className="flex items-center gap-1 text-[11px] font-medium text-amber-500">
                <span>⚠</span>
                <span>Target not reachable — encoded at minimum quality</span>
              </p>
            )}
          </div>
        )}

        {/* Error message */}
        {isError && job.errorMessage && (
          <p className="mt-1.5 truncate text-[11px] font-medium text-error" title={job.errorMessage}>
            {job.errorMessage}
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex shrink-0 items-center gap-1 pt-0.5">
        {isDone && job.outputBlob && (
          <button
            type="button"
            onClick={handleDownload}
            className="cursor-pointer rounded p-1.5 text-secondary transition-colors hover:bg-success/10 hover:text-success"
            aria-label={`Download ${job.fileName}`}
          >
            <Download className="size-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => reconvertJob(job.id)}
          className="cursor-pointer rounded p-1.5 text-secondary transition-colors hover:bg-accent/10 hover:text-accent"
          aria-label={isError ? `Retry ${job.fileName}` : `Reconvert ${job.fileName}`}
          title={isError ? "Retry" : "Reconvert"}
        >
          <RefreshCw className="size-3.5" />
        </button>

        <button
          type="button"
          onClick={() => removeJob(job.id)}
          className="cursor-pointer rounded px-2 py-1 text-[10px] font-medium text-secondary/50 transition-colors hover:text-secondary"
          aria-label={`Remove ${job.fileName}`}
        >
          ✕
        </button>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// ConvertedSection
// ---------------------------------------------------------------------------

export default function ConvertedSection() {
  const jobs         = useConverterStore((s) => s.jobs);
  const clearCompleted = useConverterStore((s) => s.clearCompleted);

  const completedJobs = jobs.filter(
    (j) => j.status === "done" || j.status === "error",
  );
  const doneJobs = completedJobs.filter(
    (j) => j.status === "done" && j.outputBlob != null,
  ) as (ConversionJob & { outputBlob: Blob })[];

  async function handleDownloadAll() {
    if (doneJobs.length === 1) {
      const job      = doneJobs[0];
      const url      = createDownloadUrl(job.outputBlob);
      const baseName = job.fileName.replace(/\.[^.]+$/, "");
      const anchor   = document.createElement("a");
      anchor.href     = url;
      anchor.download = `${baseName}.${job.targetFormat}`;
      anchor.click();
      setTimeout(() => revokeDownloadUrl(url), 1000);
      return;
    }

    const zip = new JSZip();
    doneJobs.forEach((job) => {
      const baseName = job.fileName.replace(/\.[^.]+$/, "");
      zip.file(`${baseName}.${job.targetFormat}`, job.outputBlob);
    });
    const blob = await zip.generateAsync({ type: "blob" });
    saveAs(blob, "converted-images.zip");
  }

  const isEmpty = completedJobs.length === 0;

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-secondary">
          Converted ({completedJobs.length})
        </span>

        {!isEmpty && (
          <button
            type="button"
            onClick={clearCompleted}
            className="cursor-pointer text-[11px] font-medium text-secondary/60 transition-colors hover:text-secondary"
          >
            Clear All
          </button>
        )}
      </div>

      {/* Empty state */}
      {isEmpty ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-surface-elevated py-10 text-center">
          <CheckCircle2 className="size-7 text-secondary/30" />
          <p className="text-sm font-medium text-secondary/50">No converted files yet</p>
          <p className="text-[11px] text-secondary/35">
            Converted files will appear here.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {completedJobs.map((job, i) => (
                <ConvertedCard key={job.id} job={job} index={i} />
              ))}
            </AnimatePresence>
          </div>

          {doneJobs.length >= 1 && (
            <Button
              variant="primary"
              size="lg"
              className="mt-1 w-full"
              onClick={handleDownloadAll}
            >
              <Download className="size-4" />
              {doneJobs.length === 1
                ? "Download"
                : `Download All (${doneJobs.length})`}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
