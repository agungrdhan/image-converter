"use client";

import { useRef, useState } from "react";
import { Crosshair, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui";
import { useConverterStore, type CompressionMode } from "@/stores/converter-store";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const LOSSLESS_FORMATS = new Set(["png", "qoi"]);

const QUALITY_PRESETS = [
  { label: "Web",      value: 75  },
  { label: "Balanced", value: 85  },
  { label: "High",     value: 95  },
  { label: "Lossless", value: 100 },
] as const;

const SIZE_PRESETS = [
  { label: "100 KB", kb: 100   },
  { label: "250 KB", kb: 250   },
  { label: "500 KB", kb: 500   },
  { label: "1 MB",   kb: 1024  },
  { label: "2 MB",   kb: 2048  },
] as const;

// ---------------------------------------------------------------------------
// SegmentedToggle
// ---------------------------------------------------------------------------

interface Segment {
  id: CompressionMode;
  label: string;
  icon: React.ReactNode;
}

function SegmentedToggle({
  value,
  onChange,
}: {
  value: CompressionMode;
  onChange: (mode: CompressionMode) => void;
}) {
  const segments: Segment[] = [
    {
      id:    "quality",
      label: "Quality",
      icon:  <SlidersHorizontal className="size-3.5" />,
    },
    {
      id:    "targetSize",
      label: "Target Size",
      icon:  <Crosshair className="size-3.5" />,
    },
  ];

  return (
    <div className="inline-flex rounded-lg border border-surface-elevated bg-canvas p-0.5 gap-0.5">
      {segments.map((seg) => {
        const active = value === seg.id;
        return (
          <button
            key={seg.id}
            type="button"
            onClick={() => onChange(seg.id)}
            className={[
              "inline-flex cursor-pointer select-none items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-canvas",
              active
                ? "bg-accent text-white shadow-sm"
                : "text-secondary hover:text-primary",
            ].join(" ")}
            aria-pressed={active}
          >
            {seg.icon}
            {seg.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// QualityPanel
// ---------------------------------------------------------------------------

function QualityPanel() {
  const quality      = useConverterStore((s) => s.defaultQuality);
  const targetFormat = useConverterStore((s) => s.defaultTargetFormat);
  const setQuality   = useConverterStore((s) => s.setQuality);

  const isLossless = LOSSLESS_FORMATS.has(targetFormat);

  if (isLossless) {
    return (
      <div className="flex h-9 items-center rounded-lg border border-surface-elevated bg-surface px-3 text-sm font-medium text-secondary">
        Lossless — not applicable for {targetFormat.toUpperCase()}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={quality}
            onChange={(e) => {
              const val = Number(e.target.value);
              setQuality(val);
              e.currentTarget.style.setProperty("--pct", String(val));
            }}
            className="quality-slider h-1.5 w-full cursor-pointer appearance-none rounded-full accent-accent"
            style={{ "--pct": String(quality) } as React.CSSProperties}
          />
        </div>
        <span className="w-10 shrink-0 text-right text-sm font-semibold tabular-nums text-primary">
          {quality}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUALITY_PRESETS.map((preset) => (
          <Button
            key={preset.label}
            variant={quality === preset.value ? "primary" : "secondary"}
            size="sm"
            onClick={() => setQuality(preset.value)}
          >
            {preset.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TargetSizePanel
// ---------------------------------------------------------------------------

type SizeUnit = "KB" | "MB";

function TargetSizePanel() {
  const targetSizeKB  = useConverterStore((s) => s.defaultTargetSizeKB);
  const setTargetSize = useConverterStore((s) => s.setTargetSizeKB);

  // Local state for the custom input field
  const [customValue, setCustomValue] = useState<string>("");
  const [unit, setUnit]               = useState<SizeUnit>("KB");
  const inputRef                      = useRef<HTMLInputElement>(null);

  function applyCustom() {
    const num = parseFloat(customValue);
    if (!Number.isFinite(num) || num <= 0) return;
    const kb = unit === "MB" ? Math.round(num * 1024) : Math.round(num);
    setTargetSize(kb);
    setCustomValue("");
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") applyCustom();
  }

  // Human-readable label for the currently active target
  function activeLabel(kb: number): string {
    return kb >= 1024 ? `${(kb / 1024).toFixed(kb % 1024 === 0 ? 0 : 1)} MB` : `${kb} KB`;
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Preset chips */}
      <div className="flex flex-wrap gap-2">
        {SIZE_PRESETS.map((preset) => (
          <Button
            key={preset.label}
            variant={targetSizeKB === preset.kb ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTargetSize(preset.kb)}
          >
            {preset.label}
          </Button>
        ))}
      </div>

      {/* Custom input row */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center overflow-hidden rounded-lg border border-surface-elevated bg-surface focus-within:border-accent/60 focus-within:ring-1 focus-within:ring-accent/30 transition-colors">
          <input
            ref={inputRef}
            type="number"
            min={1}
            placeholder="Custom…"
            value={customValue}
            onChange={(e) => setCustomValue(e.target.value)}
            onKeyDown={handleKeyDown}
            className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-sm text-primary placeholder:text-secondary/40 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as SizeUnit)}
            className="cursor-pointer border-l border-surface-elevated bg-surface-elevated px-2 py-1.5 text-xs font-medium text-secondary focus:outline-none"
            aria-label="Size unit"
          >
            <option value="KB">KB</option>
            <option value="MB">MB</option>
          </select>
        </div>

        <Button variant="secondary" size="sm" onClick={applyCustom}>
          Set
        </Button>
      </div>

      {/* Current target indicator */}
      {targetSizeKB != null && (
        <p className="text-[11px] text-secondary">
          Target:{" "}
          <span className="font-semibold text-accent">
            {activeLabel(targetSizeKB)}
          </span>
          <button
            type="button"
            onClick={() => setTargetSize(null)}
            className="ml-2 cursor-pointer text-secondary/50 transition-colors hover:text-secondary"
            aria-label="Clear target size"
          >
            ✕ clear
          </button>
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// CompressionModeControl
// ---------------------------------------------------------------------------

export default function CompressionModeControl() {
  const mode    = useConverterStore((s) => s.defaultCompressionMode);
  const setMode = useConverterStore((s) => s.setCompressionMode);

  const infoText =
    mode === "quality"
      ? "Same quality for all files"
      : "Each file optimized to maximum quality within your size limit";

  return (
    <div className="flex flex-col gap-3">
      {/* Label row */}
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold uppercase tracking-widest text-secondary">
          Compression Mode
        </span>
        <span className="text-[11px] text-secondary/60">
          Applies to new files. Override per file in the queue.
        </span>
      </div>

      {/* Segmented toggle */}
      <SegmentedToggle value={mode} onChange={setMode} />

      {/* Active panel */}
      {mode === "quality" ? <QualityPanel /> : <TargetSizePanel />}

      {/* Contextual hint */}
      <p className="text-[11px] italic text-secondary/50">{infoText}</p>
    </div>
  );
}
