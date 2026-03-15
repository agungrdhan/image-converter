"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useDropzone, type FileRejection, type Accept } from "react-dropzone";
import { UploadCloud } from "lucide-react";
import { Toast } from "@/components/ui/Toast";
import { useConverterStore, MAX_QUEUE_SIZE } from "@/stores/converter-store";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ACCEPTED_TYPES: Accept = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png":  [".png"],
  "image/webp": [".webp"],
  "image/avif": [".avif"],
  "image/jxl":  [".jxl"],
  "image/qoi":  [".qoi"],
};

// ---------------------------------------------------------------------------
// DropZone
// ---------------------------------------------------------------------------

interface DropZoneProps {
  onFilesAccepted: (files: File[]) => void;
  onFilesRejected?: (rejections: FileRejection[]) => void;
  /** Additional external disabled flag (queue-full state is handled internally). */
  disabled?: boolean;
}

export default function DropZone({
  onFilesAccepted,
  onFilesRejected,
  disabled = false,
}: DropZoneProps) {
  // ── Reactive slot count from the store ───────────────────────────────────
  const activeCount = useConverterStore(
    (s) => s.jobs.filter((j) => j.status === "queued" || j.status === "processing").length,
  );
  const slotsRemaining = Math.max(0, MAX_QUEUE_SIZE - activeCount);
  const isFull         = slotsRemaining === 0;
  const isDisabled     = disabled || isFull;

  // Compact when any job exists (queued, processing, or converted)
  const isCompact = useConverterStore((s) => s.jobs.length > 0);

  // ── Limit-exceeded toast ─────────────────────────────────────────────────
  const [toastVisible,  setToastVisible]  = useState(false);
  const [toastMessage,  setToastMessage]  = useState("");

  // ── Glow effect refs (all imperative — zero re-renders for mouse tracking) ──
  const containerRef      = useRef<HTMLDivElement>(null);
  const glowBorderRef     = useRef<HTMLDivElement>(null);
  const surfaceRef        = useRef<HTMLDivElement>(null);
  const dragRingsRef      = useRef<HTMLDivElement>(null);
  const mousePositionRef  = useRef({ x: 0, y: 0 });
  const rafIdRef          = useRef<number | null>(null);
  // Cached media-query results — populated after mount, updated on change
  const canHoverRef              = useRef(false);
  const prefersReducedMotionRef  = useRef(false);

  // ── Drop handler ─────────────────────────────────────────────────────────
  const handleDrop = useCallback(
    (accepted: File[], rejected: FileRejection[]) => {
      if (rejected.length > 0) onFilesRejected?.(rejected);
      if (accepted.length === 0) return;

      if (accepted.length > slotsRemaining) {
        const toAdd = accepted.slice(0, slotsRemaining);
        if (toAdd.length > 0) onFilesAccepted(toAdd);
        setToastMessage(
          `Limit reached — only ${toAdd.length} of ${accepted.length} ${accepted.length === 1 ? "file was" : "files were"} added. Maximum ${MAX_QUEUE_SIZE} files at a time.`,
        );
        setToastVisible(true);
      } else {
        onFilesAccepted(accepted);
      }
    },
    [onFilesAccepted, onFilesRejected, slotsRemaining],
  );

  const { getRootProps, getInputProps, isDragActive, isDragReject } =
    useDropzone({
      onDrop:   handleDrop,
      accept:   ACCEPTED_TYPES,
      disabled: isDisabled,
      multiple: true,
    });

  // ── Media-query setup (runs once after mount) ─────────────────────────────
  useEffect(() => {
    const hoverMq  = window.matchMedia("(hover: hover)");
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");

    canHoverRef.current             = hoverMq.matches;
    prefersReducedMotionRef.current = motionMq.matches;

    const onHoverChange  = (e: MediaQueryListEvent) => { canHoverRef.current             = e.matches; };
    const onMotionChange = (e: MediaQueryListEvent) => { prefersReducedMotionRef.current = e.matches; };

    hoverMq.addEventListener("change",  onHoverChange);
    motionMq.addEventListener("change", onMotionChange);
    return () => {
      hoverMq.removeEventListener("change",  onHoverChange);
      motionMq.removeEventListener("change", onMotionChange);
    };
  }, []);

  // ── RAF cleanup on unmount ────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  // ── Mouse tracking (requestAnimationFrame → CSS custom props, no state) ──
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!canHoverRef.current || prefersReducedMotionRef.current) return;
    if (!containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    mousePositionRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };

    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = requestAnimationFrame(() => {
      if (!containerRef.current) return;
      const { x, y } = mousePositionRef.current;
      containerRef.current.style.setProperty("--glow-x", `${x}px`);
      containerRef.current.style.setProperty("--glow-y", `${y}px`);
    });
  }, []);

  const handleMouseEnter = useCallback(() => {
    if (!canHoverRef.current || prefersReducedMotionRef.current) return;
    if (glowBorderRef.current) {
      glowBorderRef.current.style.transition = "opacity 300ms ease";
      glowBorderRef.current.style.opacity    = "1";
    }
    if (surfaceRef.current) {
      surfaceRef.current.style.transition = "opacity 300ms ease";
      surfaceRef.current.style.opacity    = "1";
    }
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (!canHoverRef.current || prefersReducedMotionRef.current) return;
    if (glowBorderRef.current) {
      glowBorderRef.current.style.transition = "opacity 500ms ease";
      glowBorderRef.current.style.opacity    = "0";
    }
    if (surfaceRef.current) {
      surfaceRef.current.style.transition = "opacity 500ms ease";
      surfaceRef.current.style.opacity    = "0";
    }
  }, []);

  // ── Track cursor during OS file drag (mousemove doesn't fire during drag) ──
  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!canHoverRef.current || prefersReducedMotionRef.current) return;
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    mousePositionRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = requestAnimationFrame(() => {
      if (!containerRef.current) return;
      const { x, y } = mousePositionRef.current;
      containerRef.current.style.setProperty("--glow-x", `${x}px`);
      containerRef.current.style.setProperty("--glow-y", `${y}px`);
    });
  }, []);

  // ── Drag-active: rings always respond; glow only on hover-capable devices ──
  useEffect(() => {
    // Concentric rings fade in/out on drag regardless of device type
    if (dragRingsRef.current) {
      dragRingsRef.current.style.transition = isDragActive
        ? "opacity 400ms ease"
        : "opacity 700ms ease";
      dragRingsRef.current.style.opacity = isDragActive ? "1" : "0";
    }

    // Glow intensification requires a pointer device
    if (!canHoverRef.current || prefersReducedMotionRef.current) return;

    if (isDragActive) {
      containerRef.current?.style.setProperty("--glow-radius",   "380px");
      containerRef.current?.style.setProperty("--surface-alpha", "0.13");
      if (glowBorderRef.current) {
        glowBorderRef.current.style.transition = "opacity 150ms ease";
        glowBorderRef.current.style.opacity    = "1";
      }
      if (surfaceRef.current) {
        surfaceRef.current.style.transition = "opacity 150ms ease";
        surfaceRef.current.style.opacity    = "1";
      }
    } else {
      containerRef.current?.style.setProperty("--glow-radius",   "260px");
      containerRef.current?.style.setProperty("--surface-alpha", "0.05");
    }
  }, [isDragActive]);

  // ── Visual state ─────────────────────────────────────────────────────────
  //
  // The outer wrapper uses p-px so its own background colour bleeds through
  // as a 1 px border ring. Changing outerBg is how we recolour the border.
  const outerBg = isFull
    ? "bg-surface-elevated"
    : isDragReject
    ? "bg-error/80"
    : isDragActive
    ? "bg-accent"
    : "bg-white/[0.18] motion-reduce:hover:bg-accent/50";

  const bgColor = isDragReject ? "bg-error/10" : "bg-[#0D0D1A]";

  const iconColor = isFull
    ? "text-secondary/25"
    : isDragReject
    ? "text-error"
    : isDragActive
    ? "text-accent"
    : "text-secondary";

  // ── Subtitle text ─────────────────────────────────────────────────────────
  function subtitleLine() {
    if (isFull) {
      return (
        <p className="text-xs text-secondary/50">
          Queue is full — convert or remove files to add more
        </p>
      );
    }
    const slotText =
      activeCount === 0
        ? `up to ${MAX_QUEUE_SIZE} files`
        : `up to ${slotsRemaining} more ${slotsRemaining === 1 ? "file" : "files"}`;

    return (
      <p className="text-xs text-secondary">
        JPEG, PNG, WebP, AVIF, JXL, QOI &mdash; {slotText}
      </p>
    );
  }

  return (
    <>
      {/*
        Outer wrapper — p-px means the wrapper's own background-color bleeds
        through as a 1 px "border" ring around the inner content div.
        outerBg drives that border colour (neutral / error / accent).
        CSS custom properties live here so every descendant gradient inherits
        them via var() without any extra DOM wiring.
      */}
      <motion.div
        ref={containerRef}
        layout="size"
        transition={{ layout: { duration: 0.35, ease: [0.25, 0.1, 0.25, 1] } }}
        className={[
          "group relative w-full rounded-2xl p-px transition-colors duration-150",
          outerBg,
          isFull ? "cursor-not-allowed opacity-40" : "cursor-pointer",
        ].join(" ")}
        style={
          {
            "--glow-x":        "50%",
            "--glow-y":        "50%",
            "--glow-radius":   "260px",
            "--surface-alpha": "0.05",
          } as React.CSSProperties
        }
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onDragOver={handleDragOver}
      >
        {/*
          ── Cursor-tracking glow border ────────────────────────────────────
          absolute inset-0 inside a p-px parent covers the full outer area
          (CSS positions absolute children relative to the padding box), so
          this gradient overlays the wrapper's background-colour border ring.
          Near the cursor → #6C5CE7 violet; away from cursor → transparent
          (outer wrapper bg shows through instead).
          Hidden entirely by CSS when prefers-reduced-motion is active —
          the wrapper's motion-reduce:hover:bg-accent/40 class provides a
          static WCAG-compliant hover signal instead.
        */}
        <div
          ref={glowBorderRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl motion-reduce:hidden"
          style={{
            opacity:    0,
            background: [
              "radial-gradient(circle at var(--glow-x, 50%) var(--glow-y, 50%),",
              "  rgba(255, 255, 255, 0.90) 0px,",
              "  rgba(185, 168, 252, 0.95) 18px,",
              "  #6C5CE7 60px,",
              "  transparent var(--glow-radius, 260px)",
              ")",
            ].join(" "),
          }}
        />

        {/*
          ── Dropzone root (inner content div) ──────────────────────────────
          Fills the wrapper's content area (wrapper padding = 1 px gap on
          each side). border-radius is 1 px less than the wrapper so corners
          align perfectly with the 1 px border ring.
        */}
        <div
          {...getRootProps()}
          className={[
            "relative flex w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-[15px] px-8 text-center transition-[background-color,padding] duration-350 ease-out outline-none",
            isCompact ? "py-10" : "py-16",
            bgColor,
          ].join(" ")}
        >
          {/*
            ── Surface reflection ──────────────────────────────────────────
            Very faint radial violet light — like a matte surface catching a
            tiny hint of a nearby glow.  Intentionally subtle (rgba alpha
            is driven by --surface-alpha, default 0.06).
            Hidden by CSS when prefers-reduced-motion is active.
          */}
          {/* ── Surface reflection (cursor-following) ──────────────────── */}
          <div
            ref={surfaceRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[15px] motion-reduce:hidden"
            style={{
              opacity:    0,
              background:
                "radial-gradient(circle at var(--glow-x, 50%) var(--glow-y, 50%), rgba(108, 92, 231, var(--surface-alpha, 0.05)) 0%, transparent 65%)",
            }}
          />

          {/*
            ── Drag-active concentric rings ────────────────────────────────
            Three rings centered in the zone, fading outward in opacity.
            They radiate from the center like a sonar/radar pulse, providing
            depth and visual interest without any solid fill.
            overflow-hidden on the parent clips them to the rounded rect —
            the resulting arcs look intentional on a wide, short container.
            Hidden for reduced-motion users.
          */}
          <div
            ref={dragRingsRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 motion-reduce:hidden"
            style={{
              opacity: 0,
              background: [
                "radial-gradient(circle at 50% 50%, transparent 128px, rgba(108,92,231,0.20) 129px, rgba(108,92,231,0.20) 131px, transparent 132px)",
                "radial-gradient(circle at 50% 50%, transparent 198px, rgba(108,92,231,0.11) 199px, rgba(108,92,231,0.11) 201px, transparent 202px)",
                "radial-gradient(circle at 50% 50%, transparent 272px, rgba(108,92,231,0.05) 273px, rgba(108,92,231,0.05) 275px, transparent 276px)",
              ].join(", "),
            }}
          />

          <input {...getInputProps()} />

          <UploadCloud
            className={`size-12 transition-colors duration-150 ${iconColor}`}
            strokeWidth={1.5}
          />

          <div className="space-y-1">
            {isFull ? (
              <p className="text-sm font-medium text-secondary/50">
                Queue is full
              </p>
            ) : isDragReject ? (
              <p className="text-sm font-medium text-error">
                Some files are not supported
              </p>
            ) : isDragActive ? (
              <p className="text-sm font-medium text-primary/80">
                Drop your images here
              </p>
            ) : (
              <p className="text-sm font-medium text-primary">
                Drag &amp; drop images, or{" "}
                <span className="text-accent underline underline-offset-2">
                  browse
                </span>
              </p>
            )}

            {/* Always rendered so the layout height never shifts between states */}
            <div className={isDragActive || isDragReject ? "invisible" : undefined}>
              {subtitleLine()}
            </div>
          </div>
        </div>
      </motion.div>

      <Toast
        visible={toastVisible}
        message={toastMessage}
        duration={6000}
        onDismiss={() => setToastVisible(false)}
      />
    </>
  );
}
