/**
 * JPEG codec wrapper — lazy-loaded singleton around @jsquash/jpeg.
 *
 * The WASM module is imported and initialised only on the first call to
 * decodeJpeg() or encodeJpeg(), then cached for all subsequent calls.
 * This avoids paying the WASM compile cost until the codec is actually needed.
 */

type JpegModule = {
  decode: typeof import("@jsquash/jpeg").decode;
  encode: typeof import("@jsquash/jpeg").encode;
};

// Cached module promise — shared across both decode and encode so the WASM
// binary is only fetched and compiled once per Worker/page lifetime.
let modulePromise: Promise<JpegModule> | null = null;

function getModule(): Promise<JpegModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const [{ default: decode }, { default: encode }] = await Promise.all([
        import("@jsquash/jpeg/decode"),
        import("@jsquash/jpeg/encode"),
      ]);
      return { decode, encode };
    })();
  }
  return modulePromise;
}

/**
 * Decodes a JPEG ArrayBuffer into an ImageData object.
 *
 * @param buffer - Raw JPEG file bytes (e.g. from File.arrayBuffer())
 * @returns Decoded RGBA ImageData ready for canvas or re-encoding
 */
export async function decodeJpeg(buffer: ArrayBuffer): Promise<ImageData> {
  try {
    const { decode } = await getModule();
    const result = await decode(buffer);
    return result;
  } catch (err) {
    throw new Error(
      `JPEG decode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Encodes an ImageData object into a JPEG Blob.
 *
 * @param imageData - Source RGBA pixel data (width × height)
 * @param quality   - Compression quality 1–100 (higher = better quality, larger file)
 * @returns JPEG Blob ready for download or further processing
 */
export async function encodeJpeg(
  imageData: ImageData,
  quality: number,
): Promise<Blob> {
  try {
    const { encode } = await getModule();
    const buffer = await encode(imageData, { quality });
    return new Blob([buffer], { type: "image/jpeg" });
  } catch (err) {
    throw new Error(
      `JPEG encode failed (quality=${quality}): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
