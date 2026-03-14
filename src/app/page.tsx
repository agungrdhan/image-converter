"use client";

import DropZone from "@/components/converter/DropZone";
import FormatSelector from "@/components/converter/FormatSelector";
import QualityControl from "@/components/converter/QualityControl";
import BatchQueue from "@/components/converter/BatchQueue";
import { Button } from "@/components/ui";
import { useConverterStore } from "@/stores/converter-store";

export default function Home() {
  const addJobs = useConverterStore((s) => s.addJobs);
  const jobs = useConverterStore((s) => s.jobs);

  const hasJobs = jobs.length > 0;

  return (
    <div className="flex flex-col items-center gap-10 py-16">
      {/* Header */}
      <header className="flex flex-col items-center gap-3 text-center">
        <h1
          className="text-4xl font-bold tracking-tight"
          style={{ color: "#F8F9FD" }}
        >
          PerfectlyFix
        </h1>
        <p className="text-base" style={{ color: "#A0A0B0" }}>
          Convert images instantly. 100% private&nbsp;&mdash; nothing leaves
          your browser.
        </p>
      </header>

      {/* Drop zone */}
      <section className="w-full">
        <DropZone onFilesAccepted={addJobs} />
      </section>

      {/* Controls — only visible once files are queued */}
      {hasJobs && (
        <section
          className="flex w-full flex-col gap-6 rounded-2xl p-6"
          style={{
            backgroundColor: "#1A1A2E",
            border: "1px solid #2D2D44",
          }}
        >
          <FormatSelector />
          <div
            className="h-px w-full"
            style={{ backgroundColor: "#2D2D44" }}
          />
          <QualityControl />
          <div
            className="h-px w-full"
            style={{ backgroundColor: "#2D2D44" }}
          />
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => console.log("Convert All clicked", jobs)}
          >
            Convert All
          </Button>
        </section>
      )}

      {/* Batch queue */}
      <section id="conversion-queue" className="w-full">
        <BatchQueue />
      </section>
    </div>
  );
}
