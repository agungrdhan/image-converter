/**
 * Conversion Web Worker
 *
 * Runs decode → encode off the main thread so the UI stays responsive
 * during WASM processing. Each job is processed serially inside this
 * Worker; the main thread spawns one Worker per job for parallelism.
 *
 * Message protocol
 * ─────────────────
 * Incoming  { type: 'convert', fileBuffer, sourceFormat, targetFormat, quality }
 *   fileBuffer is received as a Transferred ArrayBuffer (zero-copy).
 *
 * Outgoing (success)  { type: 'result', blob }
 * Outgoing (error)    { type: 'error',  message }
 */

import { decode, encode } from "@/lib/codecs/index";

// ---------------------------------------------------------------------------
// Message types
// ---------------------------------------------------------------------------

export interface ConvertRequest {
  type: "convert";
  fileBuffer: ArrayBuffer;
  sourceFormat: string;
  targetFormat: string;
  quality: number;
}

export interface ConvertResult {
  type: "result";
  blob: Blob;
}

export interface ConvertError {
  type: "error";
  message: string;
}

export type WorkerOutMessage = ConvertResult | ConvertError;

// ---------------------------------------------------------------------------
// Worker message handler
// ---------------------------------------------------------------------------

(self as DedicatedWorkerGlobalScope).addEventListener(
  "message",
  async (event: MessageEvent<ConvertRequest>) => {
    const { type, fileBuffer, sourceFormat, targetFormat, quality } = event.data;

    if (type !== "convert") return;

    try {
      // Decode the source buffer into RGBA ImageData
      const imageData = await decode(fileBuffer, sourceFormat);

      // Encode ImageData into the target format Blob
      const blob = await encode(imageData, targetFormat, quality);

      // Blob is efficiently cloned by the browser's structured-clone
      // algorithm without copying the underlying byte data.
      const result: ConvertResult = { type: "result", blob };
      (self as DedicatedWorkerGlobalScope).postMessage(result);
    } catch (err) {
      const error: ConvertError = {
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      };
      (self as DedicatedWorkerGlobalScope).postMessage(error);
    }
  },
);
