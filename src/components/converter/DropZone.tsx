"use client";

import { useCallback, useState } from "react";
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

  // ── Drop handler ─────────────────────────────────────────────────────────
  const handleDrop = useCallback(
    (accepted: File[], rejected: FileRejection[]) => {
      if (rejected.length > 0) onFilesRejected?.(rejected);
      if (accepted.length === 0) return;

      if (accepted.length > slotsRemaining) {
        // Partial accept — only take what fits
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

  // ── Visual state ─────────────────────────────────────────────────────────
  const borderColor = isFull
    ? "border-surface-elevated"
    : isDragReject
    ? "border-error"
    : isDragActive
    ? "border-accent"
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
      <div
        {...getRootProps()}
        className={[
          "flex w-full flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed px-8 py-16 text-center transition-colors duration-150 outline-none",
          isFull ? "cursor-not-allowed opacity-40" : "cursor-pointer",
          borderColor,
          bgColor,
        ]
          .join(" ")
          .trim()}
      >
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

      <Toast
        visible={toastVisible}
        message={toastMessage}
        duration={6000}
        onDismiss={() => setToastVisible(false)}
      />
    </>
  );
}
