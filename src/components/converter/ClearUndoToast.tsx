"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useConverterStore } from "@/stores/converter-store";

const DURATION_MS = 5000;

export default function ClearUndoToast() {
  const pendingClear = useConverterStore((s) => s.pendingClear);
  const undoClear    = useConverterStore((s) => s.undoClear);
  const commitClear  = useConverterStore((s) => s.commitClear);

  // Progress 1 → 0 over DURATION_MS
  const [progress, setProgress] = useState(1);
  const commitRef = useRef(commitClear);
  commitRef.current = commitClear;

  useEffect(() => {
    if (pendingClear.length === 0) return;

    setProgress(1);
    const start = Date.now();

    const id = setInterval(() => {
      const p = Math.max(0, 1 - (Date.now() - start) / DURATION_MS);
      setProgress(p);
      if (p <= 0) {
        clearInterval(id);
        commitRef.current();
      }
    }, 50);

    return () => clearInterval(id);
  // Re-run (reset timer) each time pendingClear is replaced with a new array.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingClear]);

  const count       = pendingClear.length;
  const secondsLeft = Math.max(1, Math.ceil(progress * (DURATION_MS / 1000)));

  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0,  scale: 1    }}
          exit={{    opacity: 0, y: 20, scale: 0.97 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 w-max max-w-[calc(100vw-2rem)]"
        >
          <div className="overflow-hidden rounded-xl border border-surface-elevated bg-canvas shadow-2xl shadow-black/40">
            {/* Content row */}
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="text-sm text-primary">
                Cleared{" "}
                <span className="font-semibold">
                  {count} {count === 1 ? "file" : "files"}
                </span>
              </span>

              <span className="text-secondary/30">·</span>

              <button
                type="button"
                onClick={undoClear}
                className="cursor-pointer text-sm font-semibold text-accent transition-colors hover:text-accent/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
              >
                Undo
              </button>

              <span className="min-w-[2ch] text-right tabular-nums text-xs text-secondary/50">
                {secondsLeft}s
              </span>
            </div>

            {/* Countdown progress bar */}
            <div className="h-0.5 bg-surface-elevated">
              <motion.div
                className="h-full bg-accent/60 origin-left"
                style={{ scaleX: progress }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
