"use client";

import DropZone from "@/components/converter/DropZone";
import FormatSelector from "@/components/converter/FormatSelector";
import QualityControl from "@/components/converter/QualityControl";
import BatchQueue from "@/components/converter/BatchQueue";
import { Button } from "@/components/ui";
import { useConverterStore, type ConversionJob } from "@/stores/converter-store";
import { workerPool } from "@/lib/worker/worker-pool";
import { detectImageFormat } from "@/lib/utils/format-detect";

export default function Home() {
  const addJobs    = useConverterStore((s) => s.addJobs);
  const jobs       = useConverterStore((s) => s.jobs);
  const updateJob  = useConverterStore((s) => s.updateJob);

  const hasJobs      = jobs.length > 0;
  const isConverting = jobs.some((j) => j.status === "processing");
  const hasQueued    = jobs.some((j) => j.status === "queued");

  // ---------------------------------------------------------------------------
  // Conversion
  // ---------------------------------------------------------------------------

  async function handleConvertAll() {
    const queued = jobs.filter((j) => j.status === "queued");

    // Fire all queued jobs in parallel — the WorkerPool handles back-pressure.
    const tasks = queued.map(async (job) => {
      // Mark as processing immediately so the UI updates
      updateJob(job.id, { status: "processing", progress: 0 });

      try {
        // Re-detect the source format from actual file bytes (magic bytes
        // take priority over the MIME type stored in the job record).
        const sourceFormat = await detectImageFormat(job.file);

        const blob = await workerPool.convert(
          job.file,
          sourceFormat,
          job.targetFormat,
          job.quality,
        );

        updateJob(job.id, {
          status: "done",
          progress: 100,
          outputBlob: blob,
          outputSize: blob.size,
        });
      } catch (err) {
        updateJob(job.id, {
          status: "error",
          errorMessage:
            err instanceof Error ? err.message : "Unknown conversion error",
        });
      }
    });

    // Wait for all to settle — errors are already written to the store,
    // so we don't need to catch at this level.
    await Promise.allSettled(tasks);
  }

  // ---------------------------------------------------------------------------
  // Per-job download
  // ---------------------------------------------------------------------------

  function handleDownloadJob(job: ConversionJob) {
    if (!job.outputBlob) return;

    const baseName = job.fileName.replace(/\.[^.]+$/, "");
    const url = URL.createObjectURL(job.outputBlob);

    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${baseName}.${job.targetFormat}`;
    anchor.click();

    // Revoke after a short delay so the browser has time to start the download
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="flex flex-col items-center gap-10 py-16">
      {/* Header */}
      <header className="flex flex-col items-center gap-3 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-primary">
          PerfectlyFix
        </h1>
        <p className="text-base text-secondary">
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
        <section className="flex w-full flex-col gap-6 rounded-2xl border border-surface-elevated bg-surface p-6">
          <FormatSelector />
          <div className="h-px w-full bg-surface-elevated" />
          <QualityControl />
          <div className="h-px w-full bg-surface-elevated" />
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={handleConvertAll}
            disabled={isConverting || !hasQueued}
          >
            {isConverting ? "Converting…" : "Convert All"}
          </Button>
        </section>
      )}

      {/* Batch queue */}
      <section id="conversion-queue" className="w-full">
        <BatchQueue onDownloadJob={handleDownloadJob} />
      </section>
    </div>
  );
}
