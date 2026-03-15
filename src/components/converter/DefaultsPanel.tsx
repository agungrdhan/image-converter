"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import FormatSelector from "@/components/converter/FormatSelector";
import QualityControl from "@/components/converter/QualityControl";
import { useConverterStore, type GlobalSettings } from "@/stores/converter-store";

// ---------------------------------------------------------------------------
// Animation variants
// ---------------------------------------------------------------------------

const fadeUp = {
  initial: { opacity: 0, y: 5  },
  animate: { opacity: 1, y: 0, transition: { duration: 0.18, ease: "easeOut" as const } },
  exit:    { opacity: 0, y: -3, transition: { duration: 0.13, ease: "easeIn"  as const } },
};

// ---------------------------------------------------------------------------
// DefaultsPanel
// ---------------------------------------------------------------------------

export default function DefaultsPanel() {
  // ── Global defaults (read) ─────────────────────────────────────────────
  const targetFormat       = useConverterStore((s) => s.defaultTargetFormat);
  const quality            = useConverterStore((s) => s.defaultQuality);
  const compressionMode    = useConverterStore((s) => s.defaultCompressionMode);
  const targetSizeKB       = useConverterStore((s) => s.defaultTargetSizeKB);
  const applyToAllOverridden = useConverterStore((s) => s.applyToAllOverridden);

  // ── Derived counts (reactive selectors) ────────────────────────────────
  const queuedCount   = useConverterStore(
    (s) => s.jobs.filter((j) => j.status === "queued").length,
  );
  const overrideCount = useConverterStore(
    (s) => s.jobs.filter((j) => j.status === "queued" && j.isOverridden).length,
  );

  // ── Inline prompt state ────────────────────────────────────────────────
  const [showPrompt, setShowPrompt] = useState(false);
  const promptTimerRef              = useRef<ReturnType<typeof setTimeout> | null>(null);
  const promptRef                   = useRef<HTMLDivElement>(null);

  // Track previous defaults so we only fire on genuine changes
  const prevDefaultsRef = useRef<GlobalSettings | null>(null);

  function openPrompt() {
    setShowPrompt(true);
    if (promptTimerRef.current) clearTimeout(promptTimerRef.current);
    promptTimerRef.current = setTimeout(() => setShowPrompt(false), 5000);
  }

  function closePrompt() {
    setShowPrompt(false);
    if (promptTimerRef.current) {
      clearTimeout(promptTimerRef.current);
      promptTimerRef.current = null;
    }
  }

  // Show prompt whenever a global default changes and overrides exist.
  // overrideCount is intentionally excluded from deps — we only want to
  // fire when the user changes a setting, not when the count changes by itself.
  useEffect(() => {
    const current: GlobalSettings = { targetFormat, quality, compressionMode, targetSizeKB };

    if (prevDefaultsRef.current === null) {
      prevDefaultsRef.current = current;
      return;
    }

    const prev = prevDefaultsRef.current;
    const changed =
      prev.targetFormat    !== targetFormat    ||
      prev.quality         !== quality         ||
      prev.compressionMode !== compressionMode ||
      prev.targetSizeKB    !== targetSizeKB;

    prevDefaultsRef.current = current;

    if (changed && overrideCount > 0) {
      openPrompt();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetFormat, quality, compressionMode, targetSizeKB]);

  // Auto-dismiss prompt when all overrides are cleared externally
  useEffect(() => {
    if (overrideCount === 0 && showPrompt) closePrompt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overrideCount]);

  // Dismiss on pointer-down outside the prompt
  useEffect(() => {
    if (!showPrompt) return;
    function onPointerDown(e: PointerEvent) {
      if (promptRef.current && !promptRef.current.contains(e.target as Node)) {
        closePrompt();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [showPrompt]);

  // Snapshot of current global defaults for passing to applyToAllOverridden
  const currentDefaults: GlobalSettings = { targetFormat, quality, compressionMode, targetSizeKB };

  function handleApplyToAll() {
    applyToAllOverridden(currentDefaults);
    closePrompt();
  }

  // ── Status line key — drives AnimatePresence cross-transitions ─────────
  const syncKey =
    overrideCount === 0            ? "all-synced"    :
    overrideCount === queuedCount  ? "all-overridden" :
                                     "partial";

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <section className="w-full">
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-secondary/35">
        Defaults for new files
      </p>

      {/* Controls row — always the same size, never affected by status below */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-10">
        <div className="min-w-0 flex-1">
          <FormatSelector compact />
        </div>
        <div className="h-px w-full bg-surface-elevated/60 sm:hidden" />
        <div className="w-px shrink-0 self-stretch bg-surface-elevated/60 max-sm:hidden" />
        <div className="flex-1">
          <QualityControl compact />
        </div>
      </div>

      {/* ── Inline "apply to overridden" prompt ─────────────────────────── */}
      <AnimatePresence>
        {showPrompt && (
          <motion.div
            ref={promptRef}
            key="apply-prompt"
            variants={fadeUp}
            initial="initial"
            animate="animate"
            exit="exit"
            className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]"
          >
            <span className="text-secondary/60">Apply to custom files too?</span>
            <span className="select-none text-secondary/30" aria-hidden>·</span>
            <button
              type="button"
              onClick={handleApplyToAll}
              className="cursor-pointer font-medium text-accent transition-colors hover:text-accent/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
            >
              Apply to all
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Sync status line ─────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {queuedCount > 0 && (
          <motion.div
            key={syncKey}
            variants={fadeUp}
            initial="initial"
            animate="animate"
            exit="exit"
            className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]"
          >
            {syncKey === "all-synced" && (
              <span className="text-accent/80">
                Applies to all {queuedCount}{" "}
                {queuedCount === 1 ? "file" : "files"}
              </span>
            )}

            {syncKey === "all-overridden" && (
              <>
                <span className="text-secondary/50">
                  All files have custom settings
                </span>
                <Dot />
                <ResetLink onClick={handleApplyToAll} />
              </>
            )}

            {syncKey === "partial" && (
              <>
                <span className="text-secondary/70">
                  Applies to {queuedCount - overrideCount} of {queuedCount}{" "}
                  {queuedCount === 1 ? "file" : "files"}
                </span>
                <Dot />
                <span className="text-secondary/50">
                  {overrideCount}{" "}
                  {overrideCount === 1 ? "has" : "have"} custom settings
                </span>
                <Dot />
                <ResetLink onClick={handleApplyToAll} />
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Small shared sub-components
// ---------------------------------------------------------------------------

function Dot() {
  return (
    <span className="select-none text-secondary/30" aria-hidden>·</span>
  );
}

function ResetLink({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer text-accent transition-colors hover:text-accent/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
    >
      Reset all to defaults
    </button>
  );
}
