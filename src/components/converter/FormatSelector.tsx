"use client";

import { FormatChip } from "@/components/ui";
import { useConverterStore } from "@/stores/converter-store";

interface FormatGroup {
  label: string;
  formats: { id: string; display: string }[];
}

const FORMAT_GROUPS: FormatGroup[] = [
  {
    label: "Common",
    formats: [
      { id: "jpeg", display: "JPEG" },
      { id: "png", display: "PNG" },
      { id: "webp", display: "WebP" },
      { id: "gif", display: "GIF" },
    ],
  },
  {
    label: "Modern",
    formats: [
      { id: "avif", display: "AVIF" },
      { id: "jxl", display: "JPEG XL" },
      { id: "qoi", display: "QOI" },
    ],
  },
];

const FORMAT_TOOLTIPS: Record<string, string> = {
  jpeg: "Best for photos. Smallest file size, slight quality loss.",
  png: "Best for screenshots and graphics. Lossless, larger files.",
  webp: "Best all-around. Great quality at small sizes. Supported everywhere.",
  avif: "Next-gen format. Best compression but slower to encode.",
  jxl: "Next-gen format. Excellent quality. Limited browser support.",
  qoi: "Lossless, very fast. Niche format for technical use.",
  gif: "Best for animated images. Limited color palette.",
};

interface FormatSelectorProps {
  /** Hides the section heading and renders all chips in a single flat row. */
  compact?: boolean;
}

export default function FormatSelector({ compact = false }: FormatSelectorProps) {
  const targetFormat    = useConverterStore((s) => s.defaultTargetFormat);
  const setTargetFormat = useConverterStore((s) => s.setTargetFormat);

  const allFormats = FORMAT_GROUPS.flatMap((g) => g.formats);

  if (compact) {
    return (
      <div className="flex flex-wrap gap-2">
        {allFormats.map((fmt) => (
          <FormatChip
            key={fmt.id}
            format={fmt.display}
            selected={targetFormat === fmt.id}
            onClick={() => setTargetFormat(fmt.id)}
            tooltip={FORMAT_TOOLTIPS[fmt.id]}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-medium text-secondary">
          Output format
        </span>
        <span className="text-[11px] text-secondary/60">
          Applies to new files. Override per file in the queue.
        </span>
      </div>

      {/* Mobile: single horizontal scroll row */}
      <div className="flex gap-2 overflow-x-auto pb-1 sm:hidden">
        {allFormats.map((fmt) => (
          <FormatChip
            key={fmt.id}
            format={fmt.display}
            selected={targetFormat === fmt.id}
            onClick={() => setTargetFormat(fmt.id)}
            tooltip={FORMAT_TOOLTIPS[fmt.id]}
          />
        ))}
      </div>

      {/* Desktop: grouped rows */}
      <div className="hidden flex-col gap-3 sm:flex">
        {FORMAT_GROUPS.map((group) => (
          <div key={group.label} className="flex items-center gap-3">
            <span className="w-14 shrink-0 text-[10px] font-medium text-secondary/50">
              {group.label}
            </span>
            <div className="flex flex-wrap gap-2">
              {group.formats.map((fmt) => (
                <FormatChip
                  key={fmt.id}
                  format={fmt.display}
                  selected={targetFormat === fmt.id}
                  onClick={() => setTargetFormat(fmt.id)}
                  tooltip={FORMAT_TOOLTIPS[fmt.id]}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
