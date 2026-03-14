"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { ArrowRight, ChevronDown, Crosshair, Inbox, SlidersHorizontal, Square, Trash2, TriangleAlert } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { useConverterStore, type CompressionMode, type ConversionJob, type ProcessingPhase } from "@/stores/converter-store";
import { formatFileSize, truncateFileName } from "@/lib/utils/file-utils";
import { workerPool } from "@/lib/worker/worker-pool";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const FORMAT_OPTIONS = [
  { id: "jpeg", display: "JPEG" },
  { id: "png",  display: "PNG"  },
  { id: "webp", display: "WebP" },
  { id: "avif", display: "AVIF" },
  { id: "jxl",  display: "JXL"  },
  { id: "qoi",  display: "QOI"  },
] as const;

const SIZE_PRESETS = [
  { label: "100 KB", kb: 100  },
  { label: "250 KB", kb: 250  },
  { label: "500 KB", kb: 500  },
  { label: "1 MB",   kb: 1024 },
  { label: "2 MB",   kb: 2048 },
] as const;

const LOSSLESS_FORMATS = new Set(["png", "qoi"]);

// ---------------------------------------------------------------------------
// Animation variants
// ---------------------------------------------------------------------------

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.22, ease: "easeOut" } },
  exit:   { opacity: 0, x: -16, transition: { duration: 0.16 } },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function phaseLabel(phase: ProcessingPhase | null, pass: number | null): string {
  if (!phase) return "Processing…";
  if (phase === "decoding")   return "Decoding…";
  if (phase === "optimizing") return "Optimizing…";
  if (phase === "encoding")   return pass != null ? `Encoding (pass ${pass})…` : "Encoding…";
  return "Processing…";
}

// ---------------------------------------------------------------------------
// Warning helpers
// ---------------------------------------------------------------------------

/** Normalises format strings so "jpg" and "jpeg" compare equal. */
function normaliseFormat(fmt: string): string {
  const l = fmt.toLowerCase();
  return l === "jpg" ? "jpeg" : l;
}

/**
 * Returns an amber warning message for a queued job, or null if none.
 * The two warnings are mutually exclusive by compressionMode.
 */
function queueWarning(job: ConversionJob): string | null {
  if (job.status !== "queued") return null;

  // Feature 1 — same format in quality mode (lossy re-encode is wasteful)
  if (
    job.compressionMode === "quality" &&
    normaliseFormat(job.sourceFormat) === normaliseFormat(job.targetFormat)
  ) {
    return "Same format — consider changing output or using Target Size mode.";
  }

  // Feature 2 — target size is less than 5% of the original file size
  if (
    job.compressionMode === "targetSize" &&
    job.targetSizeKB != null &&
    job.targetSizeKB * 1024 < job.fileSize * 0.05
  ) {
    return "Very aggressive target — quality may be significantly reduced.";
  }

  return null;
}

// ---------------------------------------------------------------------------
// ElapsedTimer
// ---------------------------------------------------------------------------

function ElapsedTimer({ startedAt }: { startedAt: number }) {
  const [elapsed, setElapsed] = useState(() => Date.now() - startedAt);

  useEffect(() => {
    const id = setInterval(() => setElapsed(Date.now() - startedAt), 100);
    return () => clearInterval(id);
  }, [startedAt]);

  return (
    <span className="tabular-nums text-[10px] text-secondary">
      {(elapsed / 1000).toFixed(1)}s
    </span>
  );
}

// ---------------------------------------------------------------------------
// Thumbnail
// ---------------------------------------------------------------------------

function Thumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return url ? (
    <img
      src={url}
      alt=""
      aria-hidden
      className="size-10 shrink-0 rounded-lg object-cover bg-surface-elevated"
    />
  ) : (
    <div className="size-10 shrink-0 animate-pulse rounded-lg bg-surface-elevated" />
  );
}

// ---------------------------------------------------------------------------
// FormatDropdown
// ---------------------------------------------------------------------------

function FormatDropdown({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (fmt: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        className="inline-flex cursor-pointer items-center gap-0.5 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent disabled:cursor-default disabled:opacity-50"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Target format: ${value}. Click to change.`}
      >
        <Badge label={value} />
        <ChevronDown
          className={[
            "size-2.5 text-secondary transition-transform duration-150",
            open ? "rotate-180" : "",
          ].join(" ")}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0,  scale: 1    }}
            exit={{    opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.12 }}
            role="listbox"
            className="absolute left-0 top-full z-50 mt-1 flex min-w-[80px] flex-col overflow-hidden rounded-lg border border-surface-elevated bg-canvas shadow-xl"
          >
            {FORMAT_OPTIONS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                role="option"
                aria-selected={value === fmt.id}
                onClick={() => { onChange(fmt.id); setOpen(false); }}
                className={[
                  "cursor-pointer px-3 py-1.5 text-left text-xs font-medium whitespace-nowrap transition-colors",
                  value === fmt.id
                    ? "bg-accent/20 text-accent"
                    : "text-secondary hover:bg-surface-elevated hover:text-primary",
                ].join(" ")}
              >
                {fmt.display}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CompressionControl — per-job mode toggle + value editor
// ---------------------------------------------------------------------------

type SizeUnit = "KB" | "MB";

function targetSizeLabel(kb: number): string {
  return kb >= 1024
    ? `≤ ${(kb / 1024).toFixed(kb % 1024 === 0 ? 0 : 1)} MB`
    : `≤ ${kb} KB`;
}

function ModeToggle({
  mode,
  onChange,
}: {
  mode: CompressionMode;
  onChange: (m: CompressionMode) => void;
}) {
  return (
    <div className="flex rounded-md border border-surface-elevated bg-canvas p-0.5 gap-0.5">
      {(["quality", "targetSize"] as const).map((m) => {
        const active = mode === m;
        return (
          <button
            key={m}
            type="button"
            onClick={() => onChange(m)}
            className={[
              "inline-flex cursor-pointer select-none items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold transition-colors",
              active ? "bg-accent text-white" : "text-secondary hover:text-primary",
            ].join(" ")}
            aria-pressed={active}
          >
            {m === "quality"
              ? <><SlidersHorizontal className="size-2.5" /> Quality</>
              : <><Crosshair className="size-2.5" /> Size</>}
          </button>
        );
      })}
    </div>
  );
}

function CompressionControl({
  job,
  onUpdate,
}: {
  job: ConversionJob;
  onUpdate: (s: Partial<{ compressionMode: CompressionMode; quality: number; targetSizeKB: number | null }>) => void;
}) {
  const [open, setOpen]           = useState(false);
  const [customKB, setCustomKB]   = useState("");
  const [unit, setUnit]           = useState<SizeUnit>("KB");
  const ref                       = useRef<HTMLDivElement>(null);

  const isLossless = LOSSLESS_FORMATS.has(job.targetFormat);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  if (isLossless) {
    return (
      <span className="select-none text-[10px] font-medium text-secondary/50">
        Lossless
      </span>
    );
  }

  // Trigger label
  const triggerLabel =
    job.compressionMode === "targetSize" && job.targetSizeKB != null
      ? targetSizeLabel(job.targetSizeKB)
      : job.compressionMode === "targetSize"
      ? "≤ ?"
      : `${job.quality}%`;

  function applyCustom() {
    const num = parseFloat(customKB);
    if (!Number.isFinite(num) || num <= 0) return;
    const kb = unit === "MB" ? Math.round(num * 1024) : Math.round(num);
    onUpdate({ targetSizeKB: kb });
    setCustomKB("");
  }

  return (
    <div ref={ref} className="relative">
      {/* Trigger */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={[
          "cursor-pointer select-none rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent",
          job.compressionMode === "targetSize"
            ? "bg-accent/15 text-accent hover:bg-accent/25"
            : "text-secondary hover:text-primary",
        ].join(" ")}
        aria-label="Compression settings, click to adjust"
        aria-expanded={open}
      >
        {triggerLabel}
      </button>

      {/* Popover */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0,  scale: 1    }}
            exit={{    opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.13 }}
            className="absolute left-0 top-full z-50 mt-1.5 w-56 rounded-xl border border-surface-elevated bg-canvas p-3 shadow-xl flex flex-col gap-2.5"
          >
            {/* Mode toggle */}
            <ModeToggle
              mode={job.compressionMode}
              onChange={(m) => onUpdate({ compressionMode: m })}
            />

            {/* Quality panel */}
            {job.compressionMode === "quality" && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={1}
                    max={100}
                    step={1}
                    value={job.quality}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdate({ quality: val });
                      e.currentTarget.style.setProperty("--pct", String(val));
                    }}
                    className="quality-slider h-1.5 flex-1 cursor-pointer appearance-none rounded-full accent-accent"
                    style={{ "--pct": String(job.quality) } as React.CSSProperties}
                    aria-label="Quality"
                  />
                  <span className="w-10 shrink-0 text-right text-sm font-semibold tabular-nums text-primary">
                    {job.quality}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[75, 85, 95, 100].map((q) => (
                    <Button
                      key={q}
                      variant={job.quality === q ? "primary" : "secondary"}
                      size="sm"
                      onClick={() => onUpdate({ quality: q })}
                    >
                      {q === 100 ? "Max" : q}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Target size panel */}
            {job.compressionMode === "targetSize" && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  {SIZE_PRESETS.map((p) => (
                    <Button
                      key={p.kb}
                      variant={job.targetSizeKB === p.kb ? "primary" : "secondary"}
                      size="sm"
                      onClick={() => onUpdate({ targetSizeKB: p.kb })}
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>

                {/* Custom input */}
                <div className="flex items-center overflow-hidden rounded-lg border border-surface-elevated bg-surface focus-within:border-accent/60 focus-within:ring-1 focus-within:ring-accent/30 transition-colors">
                  <input
                    type="number"
                    min={1}
                    placeholder="Custom…"
                    value={customKB}
                    onChange={(e) => setCustomKB(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && applyCustom()}
                    className="min-w-0 flex-1 bg-transparent px-2 py-1 text-[11px] text-primary placeholder:text-secondary/40 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as SizeUnit)}
                    className="cursor-pointer border-l border-surface-elevated bg-surface-elevated px-1.5 py-1 text-[10px] font-medium text-secondary focus:outline-none"
                  >
                    <option value="KB">KB</option>
                    <option value="MB">MB</option>
                  </select>
                  <button
                    type="button"
                    onClick={applyCustom}
                    className="cursor-pointer border-l border-surface-elevated bg-surface-elevated px-2 py-1 text-[10px] font-semibold text-secondary transition-colors hover:text-primary"
                  >
                    Set
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// QueueCard
// ---------------------------------------------------------------------------

function QueueCard({ job, index }: { job: ConversionJob; index: number }) {
  const removeJob         = useConverterStore((s) => s.removeJob);
  const updateJobSettings = useConverterStore((s) => s.updateJobSettings);

  const isProcessing = job.status === "processing";
  const label        = phaseLabel(job.processingPhase, job.processingPass);
  const warning      = queueWarning(job);

  return (
    <motion.div
      layout
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className={[
        "relative flex items-start gap-3 rounded-xl border bg-surface px-3 py-2.5",
        isProcessing    ? "border-accent/30"  :
        warning         ? "border-amber-500/20" :
                          "border-surface-elevated",
      ].join(" ")}
    >
      {/* Pulsing border overlay while processing */}
      {isProcessing && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-xl border border-accent/60"
          animate={{ opacity: [0.25, 0.75, 0.25] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        />
      )}

      <div className="mt-0.5 shrink-0">
        <Thumbnail file={job.file} />
      </div>

      <div className="min-w-0 flex-1">
        <p
          className="truncate text-sm font-medium leading-tight text-primary"
          title={job.fileName}
        >
          {truncateFileName(job.fileName)}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge label={job.sourceFormat} />
          <ArrowRight className="size-3 shrink-0 text-secondary" />
          <FormatDropdown
            value={job.targetFormat}
            onChange={(fmt) => updateJobSettings(job.id, { targetFormat: fmt })}
            disabled={isProcessing}
          />

          {isProcessing ? (
            /* Processing state — animated phase label + elapsed timer */
            <div className="flex items-center gap-1.5">
              <AnimatePresence mode="wait">
                <motion.span
                  key={label}
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.18 }}
                  className="text-[10px] font-medium text-accent"
                >
                  {label}
                </motion.span>
              </AnimatePresence>
              {job.processingStartedAt != null && (
                <ElapsedTimer startedAt={job.processingStartedAt} />
              )}
            </div>
          ) : (
            /* Default queued state — file size + compression control */
            <>
              <span className="text-[10px] text-secondary">
                {formatFileSize(job.fileSize)}
              </span>
              <CompressionControl
                job={job}
                onUpdate={(s) => updateJobSettings(job.id, s)}
              />
            </>
          )}
        </div>

        {/* Inline warning — shown only when queued and a condition is triggered */}
        <AnimatePresence initial={false}>
          {warning && (
            <motion.div
              key={warning}
              initial={{ opacity: 0, height: 0, marginTop: 0 }}
              animate={{ opacity: 1, height: "auto", marginTop: 6 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.18 }}
              className="flex items-start gap-1 overflow-hidden"
            >
              <TriangleAlert className="mt-px size-3 shrink-0 text-amber-400" />
              <span className="text-[10px] leading-tight text-amber-400/90">
                {warning}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-0.5 shrink-0">
        {isProcessing ? (
          /* Cancel — terminates the worker and resets job to queued */
          <button
            type="button"
            onClick={() => workerPool.cancel(job.id)}
            className="cursor-pointer rounded p-1.5 text-secondary transition-colors hover:bg-amber-500/10 hover:text-amber-400"
            aria-label={`Cancel processing ${job.fileName}`}
            title="Cancel"
          >
            <Square className="size-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => removeJob(job.id)}
            className="cursor-pointer rounded p-1.5 text-secondary transition-colors hover:bg-error/10 hover:text-error"
            aria-label={`Remove ${job.fileName}`}
          >
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// QueueSection
// ---------------------------------------------------------------------------

interface QueueSectionProps {
  onConvertAll: () => void;
  isConverting?: boolean;
}

export default function QueueSection({
  onConvertAll,
  isConverting = false,
}: QueueSectionProps) {
  const jobs            = useConverterStore((s) => s.jobs);
  const visibleJobs     = jobs.filter((j) => j.status === "queued" || j.status === "processing");
  const queuedCount     = jobs.filter((j) => j.status === "queued").length;
  const processingCount = jobs.filter((j) => j.status === "processing").length;
  const isEmpty         = visibleJobs.length === 0;

  const countLabel = processingCount > 0
    ? `${queuedCount} queued · ${processingCount} processing`
    : String(queuedCount);

  // Platform-aware shortcut label (⌘ on Mac, Ctrl on others)
  const [isMac, setIsMac] = useState(false);
  useEffect(() => {
    setIsMac(/Mac/i.test(navigator.platform));
  }, []);

  // Keep a stable ref to onConvertAll so the keydown effect doesn't
  // need to re-register on every render.
  const onConvertAllRef = useRef(onConvertAll);
  onConvertAllRef.current = onConvertAll;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        if (!isConverting && queuedCount > 0) {
          e.preventDefault();
          onConvertAllRef.current();
        }
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isConverting, queuedCount]);

  return (
    <div className="flex flex-col gap-3">
      <span className="text-xs font-semibold uppercase tracking-widest text-secondary">
        Queue ({countLabel})
      </span>

      {isEmpty ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-surface-elevated py-10 text-center">
          <Inbox className="size-7 text-secondary/30" />
          <p className="text-sm font-medium text-secondary/50">No files in queue</p>
          <p className="text-[11px] text-secondary/35">
            Drop images above or browse to add files.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {visibleJobs.map((job, i) => (
                <QueueCard key={job.id} job={job} index={i} />
              ))}
            </AnimatePresence>
          </div>

          <Button
            variant="primary"
            size="lg"
            className="mt-1 w-full"
            onClick={onConvertAll}
            disabled={isConverting || queuedCount === 0}
          >
            {isConverting ? (
              processingCount > 0 ? `Converting (${processingCount})…` : "Converting…"
            ) : (
              <>
                {`Convert All (${queuedCount})`}
                <kbd className="ml-2 font-sans text-[11px] opacity-50 tracking-tight">
                  {isMac ? "⌘↵" : "Ctrl↵"}
                </kbd>
              </>
            )}
          </Button>
        </>
      )}
    </div>
  );
}
