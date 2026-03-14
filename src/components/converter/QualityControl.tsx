"use client";

import { Button } from "@/components/ui";
import { useConverterStore } from "@/stores/converter-store";

const LOSSLESS_FORMATS = new Set(["png", "qoi"]);

const PRESETS = [
  { label: "Web", value: 75 },
  { label: "Balanced", value: 85 },
  { label: "High", value: 95 },
  { label: "Lossless", value: 100 },
] as const;

interface QualityControlProps {
  /** Hides the section heading. */
  compact?: boolean;
}

export default function QualityControl({ compact = false }: QualityControlProps) {
  const quality      = useConverterStore((s) => s.defaultQuality);
  const targetFormat = useConverterStore((s) => s.defaultTargetFormat);
  const setQuality   = useConverterStore((s) => s.setQuality);

  const isLossless = LOSSLESS_FORMATS.has(targetFormat);

  return (
    <div className="flex flex-col gap-3">
      {!compact && (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-secondary">
            Output quality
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
        <div className="flex flex-col gap-3">
          {/* Slider row */}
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

          {/* Preset buttons */}
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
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
      )}
    </div>
  );
}
