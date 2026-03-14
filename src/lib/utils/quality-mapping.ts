/**
 * Maps a 0-100 UI quality value to the codec-specific quality scale.
 *
 * Most @jsquash codecs already use a 0-100 quality scale where higher
 * means better quality, confirmed from their defaultOptions:
 *   JPEG  (mozjpeg) — quality 0-100, default ~75
 *   WebP             — quality 0-100, default ~75
 *   AVIF             — quality 0-100, default 50
 *   JXL              — quality 0-100, default 75
 *
 * Lossless formats (PNG, QOI) never reach this function — they are
 * encoded without a quality parameter.
 */

/** Codec families that accept a quality parameter. */
export type QualityFormat = "jpeg" | "webp" | "avif" | "jxl";

/**
 * Maps a UI quality value (1-100) to the correct encoder quality for the
 * given format. Clamps the input to the valid range before mapping.
 *
 * @param quality - UI quality value (1-100)
 * @param format  - Target codec format
 * @returns Codec-specific quality number ready to pass to the encoder
 */
export function mapQuality(quality: number, format: QualityFormat): number {
  // Clamp to the universal UI range
  const q = Math.max(1, Math.min(100, quality));

  switch (format) {
    // JPEG: mozjpeg accepts 0-100, but values below 1 produce unreadable output
    case "jpeg":
      return q;

    // WebP: 0-100 maps directly; 100 enables near-lossless mode in libwebp
    case "webp":
      return q;

    // AVIF: @jsquash/avif exposes a 0-100 quality scale (higher = better).
    // quality=100 is passed through; the avif.ts codec can enable lossless
    // mode at the caller's discretion.
    case "avif":
      return q;

    // JXL: @jsquash/jxl exposes a 0-100 quality scale (higher = better).
    // quality=100 is passed through; the jxl.ts codec can enable lossless.
    case "jxl":
      return q;

    default:
      return q;
  }
}
