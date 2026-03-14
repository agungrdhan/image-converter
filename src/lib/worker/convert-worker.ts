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
 * Outgoing (progress, intermediate) { type: 'progress', phase, pass? }
 * Outgoing (quality success)        { type: 'result',          blob }
 * Outgoing (targetSize success)     { type: 'targetSizeResult', blob, quality, attempts, targetImpossible, losslessFormat }
 * Outgoing (error)                  { type: 'error',  message }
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

export interface ConvertProgressMessage {
  type: "progress";
  phase: "decoding" | "encoding" | "optimizing";
  /** Encode pass number — only present for encoding phase in targetSize mode. */
  pass?: number;
}

export type WorkerOutMessage =
  | ConvertResult
  | ConvertTargetSizeResult
  | ConvertError
  | ConvertProgressMessage;

// ---------------------------------------------------------------------------
// Worker message handler
// ---------------------------------------------------------------------------

(self as DedicatedWorkerGlobalScope).addEventListener(
  "message",
  async (event: MessageEvent<WorkerInMessage>) => {
    const { type } = event.data;

    const post = (msg: WorkerOutMessage) =>
      (self as DedicatedWorkerGlobalScope).postMessage(msg);

    try {
      if (type === "convert") {
        const { fileBuffer, sourceFormat, targetFormat, quality } = event.data;

        post({ type: "progress", phase: "decoding" });
        const imageData = await decode(fileBuffer, sourceFormat);

        post({ type: "progress", phase: "encoding" });
        const blob = await encode(imageData, targetFormat, quality);

        const result: ConvertResult = { type: "result", blob };
        post(result);

      } else if (type === "convertTargetSize") {
        const { fileBuffer, sourceFormat, targetFormat, targetSizeBytes } = event.data;

        post({ type: "progress", phase: "decoding" });
        const imageData = await decode(fileBuffer, sourceFormat);

        const result = await encodeToTargetSize(
          imageData,
          targetFormat,
          targetSizeBytes,
          (imgData, q) => encode(imgData, targetFormat, q),
          (pass) => post({ type: "progress", phase: "encoding", pass }),
        );

        post({ type: "progress", phase: "optimizing" });

        const response: ConvertTargetSizeResult = {
          type:             "targetSizeResult",
          blob:             result.blob,
          quality:          result.quality,
          attempts:         result.attempts,
          targetImpossible: result.targetImpossible,
          losslessFormat:   result.losslessFormat,
        };
        post(response);
      }
    } catch (err) {
      const error: ConvertError = {
        type:    "error",
        message: err instanceof Error ? err.message : String(err),
      };
      post(error);
    }
  },
);
