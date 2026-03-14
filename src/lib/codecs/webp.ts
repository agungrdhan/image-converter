/**
 * WebP codec wrapper — lazy-loaded singleton around @jsquash/webp.
 *
 * The WASM module is imported and initialised only on the first call,
 * then cached for all subsequent calls.
 */

type WebpModule = {
  decode: typeof import("@jsquash/webp/decode").default;
  encode: typeof import("@jsquash/webp/encode").default;
};

let modulePromise: Promise<WebpModule> | null = null;

function getModule(): Promise<WebpModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const [{ default: decode }, { default: encode }] = await Promise.all([
        import("@jsquash/webp/decode"),
        import("@jsquash/webp/encode"),
      ]);
      return { decode, encode };
    })();
  }
  return modulePromise;
}

/**
 * Decodes a WebP ArrayBuffer into an ImageData object.
 *
 * @param buffer - Raw WebP file bytes (e.g. from File.arrayBuffer())
 * @returns Decoded RGBA ImageData ready for canvas or re-encoding
 */
export async function decodeWebp(buffer: ArrayBuffer): Promise<ImageData> {
  try {
    const { decode } = await getModule();
    return await decode(buffer);
  } catch (err) {
    throw new Error(
      `WebP decode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Encodes an ImageData object into a WebP Blob.
 *
 * @param imageData - Source RGBA pixel data (width × height)
 * @param quality   - Compression quality 0–100 (higher = better quality, larger file)
 * @returns WebP Blob ready for download or further processing
 */
export async function encodeWebp(
  imageData: ImageData,
  quality: number,
): Promise<Blob> {
  try {
    const { encode } = await getModule();
    const buffer = await encode(imageData, { quality });
    return new Blob([buffer], { type: "image/webp" });
  } catch (err) {
    throw new Error(
      `WebP encode failed (quality=${quality}): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
