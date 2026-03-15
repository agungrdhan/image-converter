"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

  // ── Limit-exceeded toast ─────────────────────────────────────────────────
  const [toastVisible,  setToastVisible]  = useState(false);
  const [toastMessage,  setToastMessage]  = useState("");

  // ── Glow effect refs (all imperative — zero re-renders for mouse tracking) ──
  const containerRef      = useRef<HTMLDivElement>(null);
  const glowBorderRef     = useRef<HTMLDivElement>(null);
  const surfaceRef        = useRef<HTMLDivElement>(null);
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

  // ── Intensify glow when files are dragged over ────────────────────────────
  useEffect(() => {
    if (!canHoverRef.current || prefersReducedMotionRef.current) return;

    if (isDragActive) {
      containerRef.current?.style.setProperty("--glow-radius",    "450px");
      containerRef.current?.style.setProperty("--surface-alpha",  "0.12");
      if (glowBorderRef.current) {
        glowBorderRef.current.style.transition = "opacity 150ms ease";
        glowBorderRef.current.style.opacity    = "1";
      }
      if (surfaceRef.current) {
        surfaceRef.current.style.transition = "opacity 150ms ease";
        surfaceRef.current.style.opacity    = "1";
      }
    } else {
      containerRef.current?.style.setProperty("--glow-radius",   "300px");
      containerRef.current?.style.setProperty("--surface-alpha", "0.06");
    }
  }, [isDragActive]);

  // ── Visual state ─────────────────────────────────────────────────────────
  const baseBorderColor = isFull
    ? "border-surface-elevated"
    : isDragReject
    ? "border-error"
    : isDragActive
    ? "border-accent/60"
    : "border-surface-elevated";

  const bgColor = isFull
    ? "bg-surface"
    : isDragReject
    ? "bg-error/10"
    : isDragActive
    ? "bg-accent/10"
    : "bg-surface hover:bg-surface-elevated";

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
        Outer wrapper — positioning context for the glow layers.
        CSS custom properties for the gradient origin live here so all
        descendant gradients inherit them via var().
      */}
      <div
        ref={containerRef}
        className={[
          "group relative w-full rounded-2xl",
          isFull ? "cursor-not-allowed opacity-40" : "cursor-pointer",
        ].join(" ")}
        style={
          {
            "--glow-x":         "50%",
            "--glow-y":         "50%",
            "--glow-radius":    "300px",
            "--surface-alpha":  "0.06",
          } as React.CSSProperties
        }
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* ── Layer 1: static base border (always visible) ──────────────── */}
        <div
          aria-hidden
          className={["pointer-events-none absolute inset-0 rounded-2xl border", baseBorderColor].join(" ")}
        />

        {/*
          ── Layer 2: cursor-tracking glow border ───────────────────────────
          Hidden by CSS when prefers-reduced-motion is active.
          Background: radial gradient centred on the cursor — only the ring
          of pixels that aren't covered by the inner content div are visible,
          creating the glowing-border effect.
        */}
        <div
          ref={glowBorderRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl motion-reduce:hidden"
          style={{
            opacity:    0,
            background: "radial-gradient(circle at var(--glow-x, 50%) var(--glow-y, 50%), #6C5CE7 0%, transparent var(--glow-radius, 300px))",
          }}
        />

        {/*
          ── Layer 3: reduced-motion static hover border ────────────────────
          Only rendered (via CSS) when the user prefers reduced motion.
          No gradient, no animation — just a gentle accent-coloured ring on
          hover, satisfying the WCAG prefers-reduced-motion requirement.
        */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl border border-accent/40 opacity-0 transition-opacity duration-150 motion-reduce:group-hover:opacity-100 motion-safe:hidden"
        />

        {/*
          ── Dropzone root (inner content div) ──────────────────────────────
          Sits 1 px inside the wrapper on every side (m-px), revealing the
          wrapper's layered background as a 1 px "border".
          border-radius is 1 px less than the wrapper so the corners align.
        */}
        <div
          {...getRootProps()}
          className={[
            "relative m-px flex w-full flex-col items-center justify-center gap-4 rounded-[15px] px-8 py-16 text-center transition-colors duration-150 outline-none",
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
          <div
            ref={surfaceRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[15px] motion-reduce:hidden"
            style={{
              opacity:    0,
              background:
                "radial-gradient(circle at var(--glow-x, 50%) var(--glow-y, 50%), rgba(108, 92, 231, var(--surface-alpha, 0.06)) 0%, transparent 400px)",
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
              <p className="text-sm font-medium text-accent">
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

            {!isDragActive && !isDragReject && subtitleLine()}
          </div>
        </div>
      </div>

      <Toast
        visible={toastVisible}
        message={toastMessage}
        duration={6000}
        onDismiss={() => setToastVisible(false)}
      />
    </>
  );
}
