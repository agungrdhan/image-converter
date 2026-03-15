"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import {
  ArrowRight, ChevronDown, Crosshair, Inbox,
  SlidersHorizontal, Square, Trash2, TriangleAlert,
} from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { Toast } from "@/components/ui/Toast";
import {
  useConverterStore,
  type CompressionMode,
  type ConversionJob,
  type ProcessingPhase,
} from "@/stores/converter-store";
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
  hidden:  { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.22, ease: "easeOut" as const } },
  exit:    { opacity: 0, x: -16, transition: { duration: 0.16 } },
};

const dotVariants = {
  initial: { scale: 0, opacity: 0 },
  animate: { scale: 1, opacity: 1, transition: { duration: 0.15, ease: "easeOut" as const } },
  exit:    { scale: 0, opacity: 0, transition: { duration: 0.12, ease: "easeIn"  as const } },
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

function normaliseFormat(fmt: string): string {
  const l = fmt.toLowerCase();
  return l === "jpg" ? "jpeg" : l;
}

function queueWarning(job: ConversionJob): string | null {
  if (job.status !== "queued") return null;

  if (
    job.compressionMode === "quality" &&
    normaliseFormat(job.sourceFormat) === normaliseFormat(job.targetFormat)
  ) {
    return "Same format — consider changing output or using Target Size mode.";
  }

  if (
    job.compressionMode === "targetSize" &&
    job.targetSizeKB != null &&
    job.targetSizeKB * 1024 < job.fileSize * 0.05
  ) {
    return "Very aggressive target — quality may be significantly reduced.";
  }

  return null;
}

function targetSizeLabel(kb: number): string {
  return kb >= 1024
    ? `≤ ${(kb / 1024).toFixed(kb % 1024 === 0 ? 0 : 1)} MB`
    : `≤ ${kb} KB`;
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
// OverrideDot — accent dot indicating a per-job custom setting
// ---------------------------------------------------------------------------

function OverrideDot({ onReset }: { onReset: () => void }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div className="relative flex items-center">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onReset(); }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-label="Custom setting. Click to reset to global default."
        className="flex cursor-pointer items-center justify-center rounded-full p-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
      >
        <span className="block size-1.5 rounded-full bg-accent" />
      </button>

      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 2 }}
            animate={{ opacity: 1, scale: 1,   y: 0 }}
            exit={{    opacity: 0 }}
            transition={{ duration: 0.1 }}
            className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-surface-elevated bg-canvas px-2 py-1 text-[10px] leading-snug text-secondary shadow-xl"
          >
            Custom setting · click to reset
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// FormatDropdown
// ---------------------------------------------------------------------------

function FormatDropdown({
  value,
  onChange,
  disabled,
  onSetAsDefault,
}: {
  value: string;
  onChange: (fmt: string) => void;
  disabled?: boolean;
  onSetAsDefault?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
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
            className="absolute left-0 top-full z-50 mt-1 flex min-w-[80px] flex-col overflow-hidden rounded-lg border border-surface-elevated bg-canvas shadow-xl"
          >
            {/* Format options */}
            {FORMAT_OPTIONS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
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

            {/* Set as new default */}
            {onSetAsDefault && (
              <>
                <div className="mx-2 my-0.5 border-t border-surface-elevated/60" />
                <button
                  type="button"
                  onClick={() => { onSetAsDefault(); setOpen(false); }}
                  className="cursor-pointer px-3 py-1.5 text-left text-[10px] font-medium whitespace-nowrap text-secondary/50 transition-colors hover:text-secondary"
                >
                  Set as new default
                </button>
              </>
            )}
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
  onSetAsDefault,
}: {
  job: ConversionJob;
  onUpdate: (s: Partial<{ compressionMode: CompressionMode; quality: number; targetSizeKB: number | null }>) => void;
  onSetAsDefault?: () => void;
}) {
  const [open, setOpen]         = useState(false);
  const [customKB, setCustomKB] = useState("");
  const [unit, setUnit]         = useState<SizeUnit>("KB");
  const ref                     = useRef<HTMLDivElement>(null);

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

            {/* Set as new default */}
            {onSetAsDefault && (
              <>
                <div className="border-t border-surface-elevated/60" />
                <button
                  type="button"
                  onClick={() => { onSetAsDefault(); setOpen(false); }}
                  className="cursor-pointer text-left text-[10px] font-medium text-secondary/50 transition-colors hover:text-secondary"
                >
                  Set as new default
                </button>
              </>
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

function QueueCard({
  job,
  index,
  onDefaultsApplied,
}: {
  job: ConversionJob;
  index: number;
  onDefaultsApplied: (count: number) => void;
}) {
  const removeJob          = useConverterStore((s) => s.removeJob);
  const updateJob          = useConverterStore((s) => s.updateJob);
  const updateJobSettings  = useConverterStore((s) => s.updateJobSettings);
  const resetJobToDefaults = useConverterStore((s) => s.resetJobToDefaults);
  const applyAsNewDefault  = useConverterStore((s) => s.applyAsNewDefault);

  // Global defaults — used to detect per-field divergence
  const defaultTargetFormat    = useConverterStore((s) => s.defaultTargetFormat);
  const defaultQuality         = useConverterStore((s) => s.defaultQuality);
  const defaultCompressionMode = useConverterStore((s) => s.defaultCompressionMode);
  const defaultTargetSizeKB    = useConverterStore((s) => s.defaultTargetSizeKB);

  // Count of non-overridden queued jobs — used for "x files" in the toast
  const syncedQueuedCount = useConverterStore(
    (s) => s.jobs.filter((j) => j.status === "queued" && !j.isOverridden).length,
  );

  const isProcessing = job.status === "processing";
  const isLossless   = LOSSLESS_FORMATS.has(job.targetFormat);
  const label        = phaseLabel(job.processingPhase, job.processingPass);
  const warning      = queueWarning(job);

  // Which fields diverge from current global defaults (only matters when overridden)
  const formatOverridden = job.isOverridden &&
    job.targetFormat !== defaultTargetFormat;

  const compressionOverridden = job.isOverridden && !isLossless && (
    job.compressionMode !== defaultCompressionMode ||
    job.quality         !== defaultQuality         ||
    job.targetSizeKB    !== defaultTargetSizeKB
  );

  function handleReset() {
    resetJobToDefaults(job.id);
  }

  function handleSetAsDefault() {
    // Count non-overridden queued jobs that will receive the new defaults
    // (captured before the store update)
    const affectedCount = syncedQueuedCount;

    applyAsNewDefault({
      targetFormat:    job.targetFormat,
      quality:         job.quality,
      compressionMode: job.compressionMode,
      targetSizeKB:    job.targetSizeKB,
    });

    // This job now matches the (new) global defaults — clear its override flag
    updateJob(job.id, { isOverridden: false });

    onDefaultsApplied(affectedCount);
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
        "relative flex items-start gap-3 rounded-xl border bg-surface px-3 py-2.5",
        isProcessing ? "border-accent/30"       :
        warning      ? "border-amber-500/20"    :
                       "border-surface-elevated",
      ].join(" ")}
    >
      {/* Pulsing border while processing */}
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

          {/* Format dropdown + override dot */}
          <div className="flex items-center">
            <FormatDropdown
              value={job.targetFormat}
              onChange={(fmt) => updateJobSettings(job.id, { targetFormat: fmt })}
              disabled={isProcessing}
              onSetAsDefault={handleSetAsDefault}
            />
            <AnimatePresence>
              {formatOverridden && (
                <motion.div
                  key="fmt-dot"
                  variants={dotVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                >
                  <OverrideDot onReset={handleReset} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {isProcessing ? (
            /* Processing — animated phase label + elapsed timer */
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
            /* Queued — file size + compression control + optional compression dot */
            <>
              <span className="text-[10px] text-secondary">
                {formatFileSize(job.fileSize)}
              </span>
              <div className="flex items-center">
                <CompressionControl
                  job={job}
                  onUpdate={(s) => updateJobSettings(job.id, s)}
                  onSetAsDefault={handleSetAsDefault}
                />
                <AnimatePresence>
                  {compressionOverridden && (
                    <motion.div
                      key="cmp-dot"
                      variants={dotVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                    >
                      <OverrideDot onReset={handleReset} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>

        {/* Inline warning */}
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
  const jobs             = useConverterStore((s) => s.jobs);
  const clearQueued      = useConverterStore((s) => s.clearQueued);
  const undoQueueClear   = useConverterStore((s) => s.undoQueueClear);
  const commitQueueClear = useConverterStore((s) => s.commitQueueClear);

  const visibleJobs     = jobs.filter((j) => j.status === "queued" || j.status === "processing");
  const queuedCount     = jobs.filter((j) => j.status === "queued").length;
  const processingCount = jobs.filter((j) => j.status === "processing").length;
  const isEmpty         = visibleJobs.length === 0;

  const countLabel = processingCount > 0
    ? `${queuedCount} queued · ${processingCount} processing`
    : String(queuedCount);

  // ── Clear-all toast ───────────────────────────────────────────────────────
  const [clearToastVisible, setClearToastVisible] = useState(false);
  const [clearedCount, setClearedCount]           = useState(0);

  function handleClearAll() {
    setClearedCount(queuedCount);
    clearQueued();
    setClearToastVisible(true);
  }

  function handleUndoClear() {
    undoQueueClear();
    setClearToastVisible(false);
  }

  function handleClearToastDismiss() {
    commitQueueClear();
    setClearToastVisible(false);
  }

  // ── "New defaults applied" toast ──────────────────────────────────────────
  const [defaultsToastVisible, setDefaultsToastVisible] = useState(false);
  const [defaultsAffectedCount, setDefaultsAffectedCount] = useState(0);

  function handleDefaultsApplied(count: number) {
    setDefaultsAffectedCount(count);
    setDefaultsToastVisible(true);
  }

  function handleDefaultsToastDismiss() {
    setDefaultsToastVisible(false);
  }

  // ── Platform-aware shortcut label ─────────────────────────────────────────
  const [isMac, setIsMac] = useState(false);
  useEffect(() => {
    setIsMac(/Mac/i.test(navigator.platform));
  }, []);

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

  // ── Scroll container + fade gradient refs ─────────────────────────────────
  const scrollRef        = useRef<HTMLDivElement>(null);
  const topFadeRef       = useRef<HTMLDivElement>(null);
  const bottomFadeRef    = useRef<HTMLDivElement>(null);
  const rafScrollRef     = useRef<number | null>(null);
  const prevJobCountRef  = useRef(visibleJobs.length);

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
  }, [visibleJobs.length, updateFades]);

  // Auto-scroll to bottom when a new job is added
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (visibleJobs.length > prevJobCountRef.current) {
      requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
    }
    prevJobCountRef.current = visibleJobs.length;
  }, [visibleJobs.length]);

  // Cleanup pending RAF on unmount
  useEffect(() => () => {
    if (rafScrollRef.current !== null) cancelAnimationFrame(rafScrollRef.current);
  }, []);

  return (
    <>
      <div className="flex flex-col gap-3">

        {/* ── Fixed header ─────────────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-secondary">
            Queue ({countLabel})
          </span>
          {queuedCount > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="cursor-pointer text-[11px] font-medium text-secondary/60 transition-colors hover:text-secondary"
            >
              Clear All
            </button>
          )}
        </div>

        {/* ── Scrollable list with fade edges ──────────────────────────── */}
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
                <Inbox className="size-7 text-secondary/30" />
                <p className="text-sm font-medium text-secondary/50">No files in queue</p>
                <p className="text-[11px] text-secondary/35">
                  Drop images above or browse to add files.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2 pr-1 pb-1">
                <AnimatePresence initial={false}>
                  {visibleJobs.map((job, i) => (
                    <QueueCard
                      key={job.id}
                      job={job}
                      index={i}
                      onDefaultsApplied={handleDefaultsApplied}
                    />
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
        {!isEmpty && (
          <div
            className="sticky bottom-0 z-20 pt-8 pb-4"
            style={{ background: "linear-gradient(to bottom, transparent, #0A0A0F 45%)" }}
          >
            <Button
              variant="primary"
              size="lg"
              className="w-full"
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
          </div>
        )}

      </div>

      {/* Clear-all undo toast */}
      <Toast
        visible={clearToastVisible}
        message={`Cleared ${clearedCount} ${clearedCount === 1 ? "file" : "files"} from queue`}
        actionLabel="Undo"
        onAction={handleUndoClear}
        onDismiss={handleClearToastDismiss}
      />

      {/* New defaults toast */}
      <Toast
        visible={defaultsToastVisible}
        message={`New defaults applied to ${defaultsAffectedCount} ${defaultsAffectedCount === 1 ? "file" : "files"}`}
        duration={4000}
        onDismiss={handleDefaultsToastDismiss}
      />
    </>
  );
}
