"use client";

import DropZone from "@/components/converter/DropZone";
import FormatSelector from "@/components/converter/FormatSelector";
import QualityControl from "@/components/converter/QualityControl";
import QueueSection from "@/components/converter/QueueSection";
import ConvertedSection from "@/components/converter/ConvertedSection";
import ClearUndoToast from "@/components/converter/ClearUndoToast";
import { useConverterStore } from "@/stores/converter-store";
import { workerPool } from "@/lib/worker/worker-pool";
import { detectImageFormat } from "@/lib/utils/format-detect";

export default function Home() {
  const addJobs   = useConverterStore((s) => s.addJobs);
  const jobs      = useConverterStore((s) => s.jobs);
  const updateJob = useConverterStore((s) => s.updateJob);

  const isConverting = jobs.some((j) => j.status === "processing");

  // ---------------------------------------------------------------------------
  // Conversion — branches on each job's compressionMode
  // ---------------------------------------------------------------------------

  async function handleConvertAll() {
    const queued = jobs.filter((j) => j.status === "queued");

    const tasks = queued.map(async (job) => {
      updateJob(job.id, {
        status:              "processing",
        progress:            0,
        processingStartedAt: Date.now(),
        processingPhase:     null,
        processingPass:      null,
      });

      const onProgress = (phase: "decoding" | "encoding" | "optimizing", pass?: number) => {
        updateJob(job.id, {
          processingPhase: phase,
          processingPass:  pass ?? null,
        });
      };

      try {
        const sourceFormat = await detectImageFormat(job.file);

        if (job.compressionMode === "targetSize") {
          const targetSizeBytes = (job.targetSizeKB ?? 500) * 1024;

          const result = await workerPool.convertTargetSize(
            job.file,
            sourceFormat,
            job.targetFormat,
            targetSizeBytes,
            onProgress,
            job.id,
          );

          updateJob(job.id, {
            status:               "done",
            progress:             100,
            outputBlob:           result.blob,
            outputSize:           result.blob.size,
            quality:              result.quality,
            optimizationAttempts: result.attempts,
            targetImpossible:     result.targetImpossible,
            processingPhase:      null,
            processingPass:       null,
          });
        } else {
          const blob = await workerPool.convert(
            job.file,
            sourceFormat,
            job.targetFormat,
            job.quality,
            onProgress,
            job.id,
          );

          updateJob(job.id, {
            status:          "done",
            progress:        100,
            outputBlob:      blob,
            outputSize:      blob.size,
            processingPhase: null,
            processingPass:  null,
          });
        }
      } catch (err) {
        if (err instanceof Error && err.message === "cancelled") {
          // User cancelled — reset back to queued so the card stays editable.
          updateJob(job.id, {
            status:              "queued",
            progress:            0,
            processingPhase:     null,
            processingPass:      null,
            processingStartedAt: null,
          });
        } else {
          updateJob(job.id, {
            status:          "error",
            errorMessage:    err instanceof Error ? err.message : "Unknown conversion error",
            processingPhase: null,
            processingPass:  null,
          });
        }
      }
    });

    await Promise.allSettled(tasks);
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

      {/* Global default settings */}
      <section className="w-full rounded-2xl border border-surface-elevated bg-surface p-6">
        <p className="mb-4 text-[11px] font-semibold uppercase tracking-widest text-secondary/60">
          Default settings for new files
        </p>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-10">
          <div className="flex-1">
            <FormatSelector />
          </div>
          <div className="h-px w-full bg-surface-elevated sm:hidden" />
          <div className="w-px self-stretch bg-surface-elevated max-sm:hidden" />
          <div className="flex-1">
            <QualityControl />
          </div>
        </div>
      </section>

      {/* Two-column grid: Queue (left) | Converted (right) */}
      <section className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-2">
        <QueueSection
          onConvertAll={handleConvertAll}
          isConverting={isConverting}
        />
        <ConvertedSection />
      </section>

      {/* Fixed bottom toast for undoable Clear All */}
      <ClearUndoToast />
    </div>
  );
}
