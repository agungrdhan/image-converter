"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveAs } from "file-saver";
import JSZip from "jszip";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { ArrowRight, CheckCircle2, ChevronRight, Download, RefreshCw } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { Toast } from "@/components/ui/Toast";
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

const LOSSLESS_FORMATS = new Set(["png", "qoi"]);

function targetSizeDisplay(kb: number): string {
  return kb >= 1024
    ? `≤ ${(kb / 1024).toFixed(kb % 1024 === 0 ? 0 : 1)} MB`
    : `≤ ${kb} KB`;
}

/** One-line human-readable summary of the settings used for a completed job. */
function settingsSummary(job: ConversionJob): string | null {
  if (job.status !== "done" && job.status !== "error") return null;

  const fmt       = job.targetFormat.toUpperCase();
  const isLossless = LOSSLESS_FORMATS.has(job.targetFormat.toLowerCase());

  if (job.compressionMode === "quality") {
    return isLossless
      ? `Converted as ${fmt} (lossless)`
      : `Converted at quality ${job.quality} as ${fmt}`;
  }

  if (job.compressionMode === "targetSize") {
    if (job.targetSizeKB == null) return null;
    const target = targetSizeDisplay(job.targetSizeKB);
    if (isLossless)             return `Targeted ${target} · as ${fmt} (lossless)`;
    if (job.alreadyUnderTarget) return `Targeted ${target} · max quality as ${fmt}`;
    return `Targeted ${target} · auto quality ${job.quality} as ${fmt}`;
  }

  return null;
}

// ---------------------------------------------------------------------------
// Error helpers
// ---------------------------------------------------------------------------

/**
 * Maps a raw error string to a user-friendly explanation.
 * Pattern-matches on the most common failure modes from the WASM pipeline.
 */
function friendlyError(raw: string, targetFormat: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("decode")) {
    return "This file may be corrupted or in an unsupported variant. Try a different file.";
  }
  if (lower.includes("encode")) {
    return `Conversion to ${targetFormat.toUpperCase()} failed. Try a different output format.`;
  }
  if (
    lower.includes("wasm") ||
    lower.includes("instantiat") ||
    lower.includes("module") ||
    lower.includes("load")
  ) {
    return "Your browser couldn't load the converter engine. Try Chrome or Edge for best results.";
  }
  return "Something went wrong during conversion. Try again or use a different file.";
}

function ErrorDisplay({ raw, targetFormat }: { raw: string; targetFormat: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-1.5 flex flex-col gap-1.5">
      <p className="text-[11px] leading-snug text-error/80">
        {friendlyError(raw, targetFormat)}
      </p>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-fit cursor-pointer items-center gap-0.5 text-[10px] text-secondary/40 transition-colors hover:text-secondary/70"
        aria-expanded={open}
      >
        <ChevronRight
          className={[
            "size-2.5 transition-transform duration-150",
            open ? "rotate-90" : "",
          ].join(" ")}
        />
        Technical details
      </button>

      {open && (
        <p className="break-all font-mono text-[10px] leading-relaxed text-secondary/40">
          {raw}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Animation variants
// ---------------------------------------------------------------------------

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0,  transition: { duration: 0.22, ease: "easeOut" as const } },
  exit:   { opacity: 0, x: 16, transition: { duration: 0.16 } },
};

// ---------------------------------------------------------------------------
// ConvertedCard
// ---------------------------------------------------------------------------

function ConvertedCard({ job, index }: { job: ConversionJob; index: number }) {
  const removeJob    = useConverterStore((s) => s.removeJob);
  const reconvertJob = useConverterStore((s) => s.reconvertJob);

  const isDone   = job.status === "done";
  const isError  = job.status === "error";
  const summary  = settingsSummary(job);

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
            {job.alreadyUnderTarget ? (
              <p className="flex items-center gap-1 text-[11px] font-medium text-success/80">
                <span>✓</span>
                <span>Already under target — encoded at maximum quality</span>
              </p>
            ) : (
              <>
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
              </>
            )}
          </div>
        )}

        {/* Error message — friendly text + expandable raw details */}
        {isError && job.errorMessage && (
          <ErrorDisplay raw={job.errorMessage} targetFormat={job.targetFormat} />
        )}

        {/* Settings summary — muted one-liner for reconvert reference */}
        {summary && (
          <p className="mt-1.5 text-[10px] text-secondary/35">
            {summary}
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

        {isError ? (
          <button
            type="button"
            onClick={() => reconvertJob(job.id)}
            className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-error/25 px-2 py-1 text-[11px] font-medium text-error/70 transition-colors hover:border-error/40 hover:bg-error/10 hover:text-error"
            aria-label={`Retry ${job.fileName}`}
          >
            <RefreshCw className="size-3" />
            Retry
          </button>
        ) : (
          <button
            type="button"
            onClick={() => reconvertJob(job.id)}
            className="cursor-pointer rounded p-1.5 text-secondary transition-colors hover:bg-accent/10 hover:text-accent"
            aria-label={`Reconvert ${job.fileName}`}
            title="Reconvert"
          >
            <RefreshCw className="size-3.5" />
          </button>
        )}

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
  const jobs           = useConverterStore((s) => s.jobs);
  const clearCompleted = useConverterStore((s) => s.clearCompleted);
  const undoClear      = useConverterStore((s) => s.undoClear);
  const commitClear    = useConverterStore((s) => s.commitClear);

  const [toastVisible, setToastVisible]   = useState(false);
  const [clearedCount, setClearedCount]   = useState(0);

  const completedJobs = jobs.filter(
    (j) => j.status === "done" || j.status === "error",
  );
  const doneJobs = completedJobs.filter(
    (j) => j.status === "done" && j.outputBlob != null,
  ) as (ConversionJob & { outputBlob: Blob })[];

  function handleClearAll() {
    const count = completedJobs.length;
    clearCompleted();
    setClearedCount(count);
    setToastVisible(true);
  }

  function handleUndo() {
    undoClear();
    setToastVisible(false);
  }

  function handleToastDismiss() {
    commitClear();
    setToastVisible(false);
  }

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

  // ── Scroll container + fade gradient refs ─────────────────────────────────
  const scrollRef       = useRef<HTMLDivElement>(null);
  const topFadeRef      = useRef<HTMLDivElement>(null);
  const bottomFadeRef   = useRef<HTMLDivElement>(null);
  const rafScrollRef    = useRef<number | null>(null);
  const prevJobCountRef = useRef(completedJobs.length);

  const updateFades = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const atTop    = el.scrollTop <= 1;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    if (topFadeRef.current)    topFadeRef.current.style.opacity    = atTop    ? "0" : "1";
    if (bottomFadeRef.current) bottomFadeRef.current.style.opacity = atBottom ? "0" : "1";
  }, []);

  const handleScroll = useCallback(() => {
    if (rafScrollRef.current !== null) return;
    rafScrollRef.current = requestAnimationFrame(() => {
      updateFades();
      rafScrollRef.current = null;
    });
  }, [updateFades]);

  // Re-check fades whenever the list grows or shrinks
  useEffect(() => {
    requestAnimationFrame(updateFades);
  }, [completedJobs.length, updateFades]);

  // Auto-scroll to bottom when a new converted result appears
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (completedJobs.length > prevJobCountRef.current) {
      requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
    }
    prevJobCountRef.current = completedJobs.length;
  }, [completedJobs.length]);

  // Cleanup pending RAF on unmount
  useEffect(() => () => {
    if (rafScrollRef.current !== null) cancelAnimationFrame(rafScrollRef.current);
  }, []);

  return (
    <>
    <div className="flex flex-col gap-3">

      {/* ── Fixed header ───────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-secondary">
          Converted ({completedJobs.length})
        </span>

        {!isEmpty && (
          <button
            type="button"
            onClick={handleClearAll}
            className="cursor-pointer text-[11px] font-medium text-secondary/60 transition-colors hover:text-secondary"
          >
            Clear All
          </button>
        )}
      </div>

      {/* ── Scrollable list with fade edges ────────────────────────────── */}
      <div className="relative">
        {/* Top fade — only visible when scrolled down */}
        <div
          ref={topFadeRef}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-8 transition-opacity duration-200"
          style={{ opacity: 0, background: "linear-gradient(to bottom, #0A0A0F, transparent)" }}
        />

        <div
          ref={scrollRef}
          className="scrollbar-thin min-h-[120px] max-h-[45vh] overflow-y-auto overscroll-contain scroll-smooth"
          onScroll={handleScroll}
        >
          {isEmpty ? (
            <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-surface-elevated py-10 text-center">
              <CheckCircle2 className="size-7 text-secondary/30" />
              <p className="text-sm font-medium text-secondary/50">No converted files yet</p>
              <p className="text-[11px] text-secondary/35">
                Converted files will appear here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2 pr-1 pb-1">
              <AnimatePresence initial={false}>
                {completedJobs.map((job, i) => (
                  <ConvertedCard key={job.id} job={job} index={i} />
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Bottom fade — only visible when more content exists below */}
        <div
          ref={bottomFadeRef}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-8 transition-opacity duration-200"
          style={{ opacity: 0, background: "linear-gradient(to top, #0A0A0F, transparent)" }}
        />
      </div>

      {/* ── Sticky CTA — pins to viewport bottom when section overflows ── */}
      {!isEmpty && doneJobs.length >= 1 && (
        <div
          className="sticky bottom-0 z-20 pt-8 pb-4"
          style={{ background: "linear-gradient(to bottom, transparent, #0A0A0F 45%)" }}
        >
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={handleDownloadAll}
          >
            <Download className="size-4" />
            {doneJobs.length === 1
              ? "Download"
              : `Download All (${doneJobs.length})`}
          </Button>
        </div>
      )}

    </div>

    <Toast
      visible={toastVisible}
      message={`Cleared ${clearedCount} ${clearedCount === 1 ? "file" : "files"}`}
      actionLabel="Undo"
      onAction={handleUndo}
      onDismiss={handleToastDismiss}
    />
    </>
  );
}
