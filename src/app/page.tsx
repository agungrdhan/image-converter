"use client";

import DropZone from "@/components/converter/DropZone";
import DefaultsPanel from "@/components/converter/DefaultsPanel";
import QueueSection from "@/components/converter/QueueSection";
import ConvertedSection from "@/components/converter/ConvertedSection";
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

          if (job.fileSize <= targetSizeBytes) {
            // Source file already fits within the target — skip binary search
            // and do a single max-quality encode instead.
            const blob = await workerPool.convert(
              job.file,
              sourceFormat,
              job.targetFormat,
              100,
              onProgress,
              job.id,
            );

            updateJob(job.id, {
              status:               "done",
              progress:             100,
              outputBlob:           blob,
              outputSize:           blob.size,
              quality:              100,
              optimizationAttempts: 0,
              targetImpossible:     false,
              alreadyUnderTarget:   true,
              processingPhase:      null,
              processingPass:       null,
            });
          } else {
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
              alreadyUnderTarget:   false,
              processingPhase:      null,
              processingPass:       null,
            });
          }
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
    <div className="flex flex-col items-center gap-8 py-16">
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
        <details className="group mt-3">
          <summary className="cursor-pointer list-none text-xs text-secondary hover:text-primary">
            <span className="inline-flex items-center gap-1.5">
              <span className="text-secondary/60 group-open:rotate-90 transition-transform duration-150">
                ▶
              </span>
              How it works
            </span>
          </summary>
          <p className="mt-2 pl-5 text-[11px] leading-relaxed text-secondary/80">
            1. Drop your images → 2. Choose format &amp; quality → 3. Download
            converted files.
          </p>
        </details>
      </section>

      {/* Global default settings — format, quality/size, sync status */}
      <DefaultsPanel />

      {/* Subtle divider — separates setup area from the work area */}
      <div className="w-full border-t border-white/6" />

      {/* Two-column grid: Queue (left) | Converted (right) */}
      <section className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-2">
        <QueueSection
          onConvertAll={handleConvertAll}
          isConverting={isConverting}
        />
        <ConvertedSection />
      </section>

    </div>
  );
}
