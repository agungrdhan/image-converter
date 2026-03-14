const LOSSLESS_FORMATS = new Set(["png", "qoi"]);

const MAX_ITERATIONS = 8;

export interface TargetSizeResult {
  blob: Blob;
  quality: number;
  attempts: number;
  /** True when the best result still exceeds targetSizeBytes (quality=1 was too large). */
  targetImpossible: boolean;
  /** True when the format is lossless and quality cannot be adjusted. */
  losslessFormat: boolean;
}

/**
 * Binary-searches for the highest quality level (1–100) whose encoded output
 * fits within targetSizeBytes.
 *
 * The caller supplies encodeFn, which maps (imageData, quality) → Blob, so
 * this utility stays codec-agnostic.
 *
 * For lossless formats (PNG, QOI) quality has no effect; the function returns
 * immediately with losslessFormat: true and quality: 100.
 */
export async function encodeToTargetSize(
  imageData: ImageData,
  targetFormat: string,
  targetSizeBytes: number,
  encodeFn: (imageData: ImageData, quality: number) => Promise<Blob>,
  onProgress?: (pass: number) => void,
): Promise<TargetSizeResult> {
  // Lossless formats — quality is meaningless, return single encode immediately.
  if (LOSSLESS_FORMATS.has(targetFormat.toLowerCase())) {
    const blob = await encodeFn(imageData, 100);
    return {
      blob,
      quality: 100,
      attempts: 1,
      targetImpossible: blob.size > targetSizeBytes,
      losslessFormat: true,
    };
  }

  let low  = 1;
  let high = 100;

  let bestBlob: Blob | null    = null;
  let bestQuality              = 1;
  let attempts                 = 0;

  // Always encode at quality 1 first so we have a fallback if every attempt
  // exceeds the target.
  onProgress?.(1);
  const floorBlob = await encodeFn(imageData, 1);
  attempts++;

  if (floorBlob.size <= targetSizeBytes) {
    bestBlob    = floorBlob;
    bestQuality = 1;
  }

  while (low <= high && attempts < MAX_ITERATIONS) {
    const mid = (low + high) >> 1;

    // Skip re-encoding quality 1 — we already have it.
    let blob: Blob;
    if (mid === 1) {
      blob = floorBlob;
    } else {
      onProgress?.(attempts + 1);
      blob = await encodeFn(imageData, mid);
      attempts++;
    }

    if (blob.size <= targetSizeBytes) {
      bestBlob    = blob;
      bestQuality = mid;
      low         = mid + 1;   // fits — try higher quality
    } else {
      high = mid - 1;          // too large — try lower quality
    }

    if (high - low <= 1) break;
  }

  // If no quality produced an acceptable size, return the quality-1 result.
  if (bestBlob === null) {
    return {
      blob: floorBlob,
      quality: 1,
      attempts,
      targetImpossible: true,
      losslessFormat: false,
    };
  }

  return {
    blob: bestBlob,
    quality: bestQuality,
    attempts,
    targetImpossible: false,
    losslessFormat: false,
  };
}
