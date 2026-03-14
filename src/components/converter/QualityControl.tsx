"use client";

import React from "react";
import { Button } from "@/components/ui";
import { useConverterStore } from "@/stores/converter-store";

const LOSSLESS_FORMATS = new Set(["png", "qoi"]);

const PRESETS = [
  { label: "Web", value: 75 },
  { label: "Balanced", value: 85 },
  { label: "High", value: 95 },
  { label: "Lossless", value: 100 },
] as const;

export default function QualityControl() {
  const quality = useConverterStore((s) => s.quality);
  const targetFormat = useConverterStore((s) => s.targetFormat);
  const setQuality = useConverterStore((s) => s.setQuality);

  const isLossless = LOSSLESS_FORMATS.has(targetFormat);

  return (
    <div className="flex flex-col gap-3">
      <span
        className="text-xs font-semibold uppercase tracking-widest"
        style={{ color: "#A0A0B0" }}
      >
        Output Quality
      </span>

      {isLossless ? (
        <div
          className="flex h-9 items-center rounded-lg px-3 text-sm font-medium"
          style={{
            backgroundColor: "#1A1A2E",
            border: "1px solid #2D2D44",
            color: "#A0A0B0",
          }}
        >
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
                className="quality-slider w-full cursor-pointer appearance-none rounded-full"
                style={
                  {
                    accentColor: "#6C5CE7",
                    height: "6px",
                    "--pct": String(quality),
                  } as React.CSSProperties
                }
              />
            </div>
            <span
              className="w-10 shrink-0 text-right text-sm font-semibold tabular-nums"
              style={{ color: "#F8F9FD" }}
            >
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
