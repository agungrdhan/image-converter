/**
 * AVIF codec wrapper — lazy-loaded singleton around @jsquash/avif.
 *
 * The WASM module is imported and initialised only on the first call,
 * then cached for all subsequent calls.
 *
 * Quality note: the quality value received here is pre-mapped by the
 * caller (quality-mapping.ts). It is passed directly to the encoder
 * without further transformation.
 */

type AvifModule = {
  decode: (buffer: ArrayBuffer, options?: { bitDepth?: 8 }) => Promise<ImageData | null>;
  encode: (data: ImageData, options?: { quality?: number; qualityAlpha?: number; bitDepth?: 8 }) => Promise<ArrayBuffer>;
};

let modulePromise: Promise<AvifModule> | null = null;

function getModule(): Promise<AvifModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const [{ default: decode }, { default: encode }] = await Promise.all([
        import("@jsquash/avif/decode"),
        import("@jsquash/avif/encode"),
      ]);
      return { decode, encode };
    })();
  }
  return modulePromise;
}

/**
 * Decodes an AVIF ArrayBuffer into an ImageData object (8-bit RGBA).
 *
 * @param buffer - Raw AVIF file bytes (e.g. from File.arrayBuffer())
 * @returns Decoded RGBA ImageData ready for canvas or re-encoding
 */
export async function decodeAvif(buffer: ArrayBuffer): Promise<ImageData> {
  try {
    const { decode } = await getModule();
    const result = await decode(buffer, { bitDepth: 8 });
    if (!result) {
      throw new Error("decoder returned null — file may be corrupt or unsupported");
    }
    return result;
  } catch (err) {
    throw new Error(
      `AVIF decode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Encodes an ImageData object into an AVIF Blob.
 *
 * @param imageData - Source RGBA pixel data (width × height)
 * @param quality   - Pre-mapped quality value (passed directly to the encoder)
 * @returns AVIF Blob ready for download or further processing
 */
export async function encodeAvif(
  imageData: ImageData,
  quality: number,
): Promise<Blob> {
  try {
    const { encode } = await getModule();
    const buffer = await encode(imageData, {
      quality,
      qualityAlpha: quality,
      bitDepth: 8,
    });
    return new Blob([buffer], { type: "image/avif" });
  } catch (err) {
    throw new Error(
      `AVIF encode failed (quality=${quality}): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
