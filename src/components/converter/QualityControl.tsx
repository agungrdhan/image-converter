"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui";
import { useConverterStore } from "@/stores/converter-store";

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
  { label: "100 KB", kb: 100  },
  { label: "250 KB", kb: 250  },
  { label: "500 KB", kb: 500  },
  { label: "1 MB",   kb: 1024 },
  { label: "2 MB",   kb: 2048 },
] as const;

type SizeUnit = "KB" | "MB";

// ---------------------------------------------------------------------------
// Animation
// ---------------------------------------------------------------------------

const panelVariants = {
  initial: { opacity: 0, y: 6  },
  animate: { opacity: 1, y: 0, transition: { duration: 0.18, ease: "easeOut" as const } },
  exit:    { opacity: 0, y: -4, transition: { duration: 0.13, ease: "easeIn"  as const } },
};

// ---------------------------------------------------------------------------
// QualityControl
// ---------------------------------------------------------------------------

interface QualityControlProps {
  /** Hides the section heading. */
  compact?: boolean;
}

export default function QualityControl({ compact = false }: QualityControlProps) {
  const quality            = useConverterStore((s) => s.defaultQuality);
  const targetFormat       = useConverterStore((s) => s.defaultTargetFormat);
  const compressionMode    = useConverterStore((s) => s.defaultCompressionMode);
  const targetSizeKB       = useConverterStore((s) => s.defaultTargetSizeKB);
  const setQuality         = useConverterStore((s) => s.setQuality);
  const setCompressionMode = useConverterStore((s) => s.setCompressionMode);
  const setTargetSizeKB    = useConverterStore((s) => s.setTargetSizeKB);

  const [customKB, setCustomKB] = useState("");
  const [unit, setUnit]         = useState<SizeUnit>("KB");

  const isLossless      = LOSSLESS_FORMATS.has(targetFormat);
  const isTargetSize    = compressionMode === "targetSize";

  function applyCustomSize() {
    const num = parseFloat(customKB);
    if (!Number.isFinite(num) || num <= 0) return;
    const kb = unit === "MB" ? Math.round(num * 1024) : Math.round(num);
    setTargetSizeKB(kb);
    setCustomKB("");
  }

  function toggleMode() {
    setCompressionMode(isTargetSize ? "quality" : "targetSize");
  }

  return (
    <div className="flex flex-col gap-3">
      {!compact && (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-secondary">
            Compression
          </span>
          <span className="text-[11px] text-secondary/60">
            Applies to new files. Override per file in the queue.
          </span>
        </div>
      )}

      {isLossless ? (
        <div className="flex h-9 items-center rounded-lg border border-surface-elevated bg-surface px-3 text-sm font-medium text-secondary">
          Lossless — not applicable for {targetFormat.toUpperCase()}
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {!isTargetSize ? (
            /* ── Quality panel ─────────────────────────────────────── */
            <motion.div
              key="quality"
              variants={panelVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="flex flex-col gap-3"
            >
              {/* Slider row */}
              <div className="flex items-center gap-4">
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
                  className="quality-slider h-1.5 flex-1 cursor-pointer appearance-none rounded-full accent-accent"
                  style={{ "--pct": String(quality) } as React.CSSProperties}
                  aria-label="Default output quality"
                />
                <span className="w-10 shrink-0 text-right text-sm font-semibold tabular-nums text-primary">
                  {quality}
                </span>
              </div>

              {/* Preset buttons */}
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

              {/* Mode switch */}
              <button
                type="button"
                onClick={toggleMode}
                className="w-fit cursor-pointer text-[11px] text-secondary/45 transition-colors hover:text-secondary/80"
              >
                or set target file size →
              </button>
            </motion.div>
          ) : (
            /* ── Target size panel ──────────────────────────────────── */
            <motion.div
              key="targetSize"
              variants={panelVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="flex flex-col gap-3"
            >
              {/* Size preset buttons */}
              <div className="flex flex-wrap gap-2">
                {SIZE_PRESETS.map((p) => (
                  <Button
                    key={p.kb}
                    variant={targetSizeKB === p.kb ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => setTargetSizeKB(p.kb)}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>

              {/* Custom size input */}
              <div className="flex items-center overflow-hidden rounded-lg border border-surface-elevated bg-surface transition-colors focus-within:border-accent/60 focus-within:ring-1 focus-within:ring-accent/30">
                <input
                  type="number"
                  min={1}
                  placeholder="Custom…"
                  value={customKB}
                  onChange={(e) => setCustomKB(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyCustomSize()}
                  className="min-w-0 flex-1 bg-transparent px-2 py-1 text-[11px] text-primary placeholder:text-secondary/40 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  aria-label="Custom target size"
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
                  onClick={applyCustomSize}
                  className="cursor-pointer border-l border-surface-elevated bg-surface-elevated px-2 py-1 text-[10px] font-semibold text-secondary transition-colors hover:text-primary"
                >
                  Set
                </button>
              </div>

              {/* Mode switch */}
              <button
                type="button"
                onClick={toggleMode}
                className="w-fit cursor-pointer text-[11px] text-secondary/45 transition-colors hover:text-secondary/80"
              >
                or set quality level →
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
