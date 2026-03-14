"use client";

import { useCallback } from "react";
import { useDropzone, type FileRejection, type Accept } from "react-dropzone";
import { UploadCloud } from "lucide-react";

const ACCEPTED_TYPES: Accept = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/avif": [".avif"],
  "image/jxl": [".jxl"],
  "image/qoi": [".qoi"],
};

interface DropZoneProps {
  onFilesAccepted: (files: File[]) => void;
  onFilesRejected?: (rejections: FileRejection[]) => void;
  maxFiles?: number;
  disabled?: boolean;
}

export default function DropZone({
  onFilesAccepted,
  onFilesRejected,
  maxFiles = 20,
  disabled = false,
}: DropZoneProps) {
  const handleDrop = useCallback(
    (accepted: File[], rejected: FileRejection[]) => {
      if (accepted.length > 0) onFilesAccepted(accepted);
      if (rejected.length > 0) onFilesRejected?.(rejected);
    },
    [onFilesAccepted, onFilesRejected],
  );

  const { getRootProps, getInputProps, isDragActive, isDragReject } =
    useDropzone({
      onDrop: handleDrop,
      accept: ACCEPTED_TYPES,
      maxFiles,
      disabled,
      multiple: true,
    });

  const borderColor = isDragReject
    ? "border-error"
    : isDragActive
      ? "border-accent"
      : "border-surface-elevated";

  const bgColor = isDragReject
    ? "bg-error/10"
    : isDragActive
      ? "bg-accent/10"
      : "bg-surface hover:bg-surface-elevated";

  const iconColor = isDragReject
    ? "text-error"
    : isDragActive
      ? "text-accent"
      : "text-secondary";

  return (
    <div
      {...getRootProps()}
      className={[
        "flex w-full cursor-pointer flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed px-8 py-16 text-center transition-colors duration-150 outline-none",
        borderColor,
        bgColor,
        disabled ? "pointer-events-none opacity-50" : "",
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
        {isDragReject ? (
          <p className="text-sm font-medium text-error">
            Some files are not supported
          </p>
        ) : isDragActive ? (
          <p className="text-sm font-medium text-accent">
            Drop your images here
          </p>
        ) : (
          <>
            <p className="text-sm font-medium text-primary">
              Drag &amp; drop images, or{" "}
              <span className="text-accent underline underline-offset-2">
                browse
              </span>
            </p>
            <p className="text-xs text-secondary">
              JPEG, PNG, WebP, AVIF, JXL, QOI &mdash; up to {maxFiles} files
            </p>
          </>
        )}
      </div>
    </div>
  );
}
