"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type Variants } from "framer-motion";
import { ArrowRight, ChevronDown, Trash2 } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { useConverterStore, type ConversionJob } from "@/stores/converter-store";
import { formatFileSize, truncateFileName } from "@/lib/utils/file-utils";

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
}: {
  value: string;
  onChange: (fmt: string) => void;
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
        onClick={() => setOpen((o) => !o)}
        className="inline-flex cursor-pointer items-center gap-0.5 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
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
// InlineQuality
// ---------------------------------------------------------------------------

function InlineQuality({
  value,
  isLossless,
  onChange,
}: {
  value: number;
  isLossless: boolean;
  onChange: (q: number) => void;
}) {
  const [open, setOpen] = useState(false);

  if (isLossless) {
    return (
      <span className="select-none text-[10px] font-medium text-secondary/50">
        Lossless
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="cursor-pointer select-none text-[10px] font-semibold tabular-nums text-secondary transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
        aria-label={`Quality ${value}, click to adjust`}
      >
        Q{value}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: "auto" }}
            exit={{    opacity: 0, width: 0     }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden"
          >
            <input
              type="range"
              min={1}
              max={100}
              step={1}
              value={value}
              onChange={(e) => onChange(Number(e.target.value))}
              className="h-1 w-20 cursor-pointer accent-accent"
              aria-label="Quality"
            />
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

  const isLossless = LOSSLESS_FORMATS.has(job.targetFormat);

  return (
    <motion.div
      layout
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="flex items-center gap-3 rounded-xl border border-surface-elevated bg-surface px-3 py-2.5"
    >
      <Thumbnail file={job.file} />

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
          />
          <span className="text-[10px] text-secondary">
            {formatFileSize(job.fileSize)}
          </span>
          <InlineQuality
            value={job.quality}
            isLossless={isLossless}
            onChange={(q) => updateJobSettings(job.id, { quality: q })}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => removeJob(job.id)}
        className="shrink-0 cursor-pointer rounded p-1.5 text-secondary transition-colors hover:bg-error/10 hover:text-error"
        aria-label={`Remove ${job.fileName}`}
      >
        <Trash2 className="size-3.5" />
      </button>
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
  const jobs = useConverterStore((s) => s.jobs);
  const queuedJobs = jobs.filter((j) => j.status === "queued");

  if (queuedJobs.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <span className="text-xs font-semibold uppercase tracking-widest text-secondary">
        Queue ({queuedJobs.length})
      </span>

      <div className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {queuedJobs.map((job, i) => (
            <QueueCard key={job.id} job={job} index={i} />
          ))}
        </AnimatePresence>
      </div>

      <Button
        variant="primary"
        size="lg"
        className="mt-1 w-full"
        onClick={onConvertAll}
        disabled={isConverting}
      >
        {isConverting ? "Converting…" : `Convert All (${queuedJobs.length})`}
      </Button>
    </div>
  );
}
