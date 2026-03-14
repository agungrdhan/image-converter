/**
 * Codec router — the single public entry point for all decode/encode operations.
 *
 * Codecs are loaded lazily via dynamic imports so unused codec WASM modules
 * are never fetched or compiled. Once loaded, each codec's own singleton
 * caching means the WASM is compiled at most once per Worker/page lifetime.
 */

import { mapQuality, type QualityFormat } from "@/lib/utils/quality-mapping";

// ---------------------------------------------------------------------------
// Decode router
// ---------------------------------------------------------------------------

/**
 * Decodes an image buffer into RGBA ImageData using the appropriate codec.
 *
 * @param buffer - Raw image file bytes
 * @param format - Source format identifier ('jpeg', 'png', 'webp', 'avif', 'jxl', 'qoi', 'gif')
 * @returns Decoded RGBA ImageData
 */
export async function decode(
  buffer: ArrayBuffer,
  format: string,
): Promise<ImageData> {
  switch (format.toLowerCase()) {
    case "jpeg":
    case "jpg": {
      const { decodeJpeg } = await import("./jpeg");
      return decodeJpeg(buffer);
    }
    case "png": {
      const { decodePng } = await import("./png");
      return decodePng(buffer);
    }
    case "webp": {
      const { decodeWebp } = await import("./webp");
      return decodeWebp(buffer);
    }
    case "avif": {
      const { decodeAvif } = await import("./avif");
      return decodeAvif(buffer);
    }
    case "jxl": {
      const { decodeJxl } = await import("./jxl");
      return decodeJxl(buffer);
    }
    case "qoi": {
      const { decodeQoi } = await import("./qoi");
      return decodeQoi(buffer);
    }
    case "gif": {
      const { decodeGif } = await import("./gif");
      return decodeGif(buffer);
    }
    default:
      throw new Error(`Unsupported source format for decode: "${format}"`);
  }
}

// ---------------------------------------------------------------------------
// Encode router
// ---------------------------------------------------------------------------

/**
 * Encodes RGBA ImageData into a Blob using the appropriate codec.
 *
 * Quality is mapped from the UI 1-100 scale to each codec's native scale
 * before being forwarded. Lossless formats (PNG, QOI) ignore the quality
 * parameter.
 *
 * @param imageData - Source RGBA pixel data
 * @param format    - Target format identifier ('jpeg', 'png', 'webp', 'avif', 'jxl', 'qoi')
 * @param quality   - UI quality value (1-100)
 * @returns Encoded image Blob
 */
export async function encode(
  imageData: ImageData,
  format: string,
  quality: number,
): Promise<Blob> {
  switch (format.toLowerCase()) {
    case "jpeg":
    case "jpg": {
      const { encodeJpeg } = await import("./jpeg");
      return encodeJpeg(imageData, mapQuality(quality, "jpeg"));
    }
    case "png": {
      const { encodePng } = await import("./png");
      return encodePng(imageData); // lossless — no quality
    }
    case "webp": {
      const { encodeWebp } = await import("./webp");
      return encodeWebp(imageData, mapQuality(quality, "webp"));
    }
    case "avif": {
      const { encodeAvif } = await import("./avif");
      return encodeAvif(imageData, mapQuality(quality, "avif"));
    }
    case "jxl": {
      const { encodeJxl } = await import("./jxl");
      return encodeJxl(imageData, mapQuality(quality, "jxl"));
    }
    case "qoi": {
      const { encodeQoi } = await import("./qoi");
      return encodeQoi(imageData); // lossless — no quality
    }
    case "gif":
      throw new Error(
        `GIF encoding is not supported. Choose a different output format.`,
      );
    default:
      throw new Error(`Unsupported target format for encode: "${format}"`);
  }
}
