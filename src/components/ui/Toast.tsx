"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

export interface ToastProps {
  /** Whether the toast is currently visible. AnimatePresence handles exit. */
  visible: boolean;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Auto-dismiss duration in ms. Defaults to 8000. */
  duration?: number;
  /** Called when the countdown reaches zero or the user dismisses. */
  onDismiss: () => void;
}

export function Toast({
  visible,
  message,
  actionLabel,
  onAction,
  duration = 8000,
  onDismiss,
}: ToastProps) {
  const [progress, setProgress] = useState(1);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!visible) return;

    setProgress(1);
    const start = Date.now();

    const id = setInterval(() => {
      const p = Math.max(0, 1 - (Date.now() - start) / duration);
      setProgress(p);
      if (p <= 0) {
        clearInterval(id);
        onDismissRef.current();
      }
    }, 50);

    return () => clearInterval(id);
  }, [visible, duration]);

  const secondsLeft = Math.max(1, Math.ceil(progress * (duration / 1000)));

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0,  scale: 1    }}
          exit={{    opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.15 } }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 w-max max-w-[calc(100vw-2rem)]"
        >
          <div className="overflow-hidden rounded-xl border border-surface-elevated bg-surface-elevated shadow-2xl shadow-black/40">
            {/* Content row */}
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="text-sm text-primary">{message}</span>

              {actionLabel && onAction && (
                <>
                  <span className="text-secondary/30" aria-hidden>·</span>
                  <button
                    type="button"
                    onClick={() => {
                      onAction();
                      onDismissRef.current();
                    }}
                    className="cursor-pointer rounded text-sm font-semibold text-accent transition-colors hover:text-accent/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                  >
                    {actionLabel}
                  </button>
                </>
              )}

              <span className="min-w-[2ch] text-right tabular-nums text-xs text-secondary/50">
                {secondsLeft}s
              </span>
            </div>

            {/* Countdown progress bar */}
            <div className="h-0.5 bg-surface">
              <motion.div
                className="h-full origin-left bg-accent/60"
                style={{ scaleX: progress }}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
