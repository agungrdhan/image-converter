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
    ? "border-red-400"
    : isDragActive
      ? "border-blue-500"
      : "border-zinc-300 dark:border-zinc-700";

  const bgColor = isDragReject
    ? "bg-red-50 dark:bg-red-950/20"
    : isDragActive
      ? "bg-blue-50 dark:bg-blue-950/20"
      : "bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800/60";

  const iconColor = isDragReject
    ? "text-red-400"
    : isDragActive
      ? "text-blue-500"
      : "text-zinc-400 dark:text-zinc-500";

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
          <p className="text-sm font-medium text-red-500">
            Some files are not supported
          </p>
        ) : isDragActive ? (
          <p className="text-sm font-medium text-blue-500">
            Drop your images here
          </p>
        ) : (
          <>
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Drag &amp; drop images, or{" "}
              <span className="text-blue-600 underline underline-offset-2 dark:text-blue-400">
                browse
              </span>
            </p>
            <p className="text-xs text-zinc-400 dark:text-zinc-500">
              JPEG, PNG, WebP, AVIF, JXL, QOI &mdash; up to {maxFiles} files
            </p>
          </>
        )}
      </div>
    </div>
  );
}
