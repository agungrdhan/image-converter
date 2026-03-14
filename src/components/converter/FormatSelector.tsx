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

export default function FormatSelector() {
  const targetFormat = useConverterStore((s) => s.defaultTargetFormat);
  const setTargetFormat = useConverterStore((s) => s.setTargetFormat);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold uppercase tracking-widest text-secondary">
          Output Format
        </span>
        <span className="text-[11px] text-secondary/60">
          Applies to new files. Override per file in the queue.
        </span>
      </div>

      {/* Mobile: single horizontal scroll row */}
      <div className="flex gap-6 overflow-x-auto pb-1 sm:hidden">
        {FORMAT_GROUPS.map((group) =>
          group.formats.map((fmt) => (
            <FormatChip
              key={fmt.id}
              format={fmt.display}
              selected={targetFormat === fmt.id}
              onClick={() => setTargetFormat(fmt.id)}
            />
          )),
        )}
      </div>

      {/* Desktop: grouped rows */}
      <div className="hidden flex-col gap-3 sm:flex">
        {FORMAT_GROUPS.map((group) => (
          <div key={group.label} className="flex items-center gap-3">
            <span className="w-14 shrink-0 text-[10px] font-medium uppercase tracking-wider text-secondary">
              {group.label}
            </span>
            <div className="flex flex-wrap gap-2">
              {group.formats.map((fmt) => (
                <FormatChip
                  key={fmt.id}
                  format={fmt.display}
                  selected={targetFormat === fmt.id}
                  onClick={() => setTargetFormat(fmt.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
