/**
 * Conversion Web Worker
 *
 * Runs decode → encode off the main thread so the UI stays responsive
 * during WASM processing. Each job is processed serially inside this
 * Worker; the main thread spawns one Worker per job for parallelism.
 *
 * Message protocol
 * ─────────────────
 * Incoming  { type: 'convert',           fileBuffer, sourceFormat, targetFormat, quality }
 * Incoming  { type: 'convertTargetSize', fileBuffer, sourceFormat, targetFormat, targetSizeBytes }
 *   fileBuffer is received as a Transferred ArrayBuffer (zero-copy).
 *
 * Outgoing (quality success)      { type: 'result',          blob }
 * Outgoing (targetSize success)   { type: 'targetSizeResult', blob, quality, attempts, targetImpossible, losslessFormat }
 * Outgoing (error)                { type: 'error',  message }
 */

import { decode, encode } from "@/lib/codecs/index";
import { encodeToTargetSize } from "@/lib/utils/target-size-encoder";

// ---------------------------------------------------------------------------
// Message types — incoming
// ---------------------------------------------------------------------------

export interface ConvertRequest {
  type: "convert";
  fileBuffer: ArrayBuffer;
  sourceFormat: string;
  targetFormat: string;
  quality: number;
}

export interface ConvertTargetSizeRequest {
  type: "convertTargetSize";
  fileBuffer: ArrayBuffer;
  sourceFormat: string;
  targetFormat: string;
  targetSizeBytes: number;
}

export type WorkerInMessage = ConvertRequest | ConvertTargetSizeRequest;

// ---------------------------------------------------------------------------
// Message types — outgoing
// ---------------------------------------------------------------------------

export interface ConvertResult {
  type: "result";
  blob: Blob;
}

export interface ConvertTargetSizeResult {
  type: "targetSizeResult";
  blob: Blob;
  quality: number;
  attempts: number;
  targetImpossible: boolean;
  losslessFormat: boolean;
}

export interface ConvertError {
  type: "error";
  message: string;
}

export type WorkerOutMessage = ConvertResult | ConvertTargetSizeResult | ConvertError;

// ---------------------------------------------------------------------------
// Worker message handler
// ---------------------------------------------------------------------------

(self as DedicatedWorkerGlobalScope).addEventListener(
  "message",
  async (event: MessageEvent<WorkerInMessage>) => {
    const { type } = event.data;

    try {
      if (type === "convert") {
        const { fileBuffer, sourceFormat, targetFormat, quality } = event.data;

        const imageData = await decode(fileBuffer, sourceFormat);
        const blob      = await encode(imageData, targetFormat, quality);

        const result: ConvertResult = { type: "result", blob };
        (self as DedicatedWorkerGlobalScope).postMessage(result);

      } else if (type === "convertTargetSize") {
        const { fileBuffer, sourceFormat, targetFormat, targetSizeBytes } = event.data;

        const imageData = await decode(fileBuffer, sourceFormat);

        const result = await encodeToTargetSize(
          imageData,
          targetFormat,
          targetSizeBytes,
          (imgData, q) => encode(imgData, targetFormat, q),
        );

        const response: ConvertTargetSizeResult = {
          type:             "targetSizeResult",
          blob:             result.blob,
          quality:          result.quality,
          attempts:         result.attempts,
          targetImpossible: result.targetImpossible,
          losslessFormat:   result.losslessFormat,
        };
        (self as DedicatedWorkerGlobalScope).postMessage(response);
      }
    } catch (err) {
      const error: ConvertError = {
        type:    "error",
        message: err instanceof Error ? err.message : String(err),
      };
      (self as DedicatedWorkerGlobalScope).postMessage(error);
    }
  },
);
