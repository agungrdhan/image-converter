/**
 * PNG codec wrapper — lazy-loaded singleton around @jsquash/png.
 *
 * PNG is always lossless, so encode() takes no quality parameter.
 * The WASM module is imported and initialised only on the first call,
 * then cached for all subsequent calls.
 */

type PngModule = {
  decode: (buffer: ArrayBuffer, options?: { bitDepth?: 8 }) => Promise<ImageData>;
  encode: (data: ImageData, options?: { bitDepth?: 8 }) => Promise<ArrayBuffer>;
};

let modulePromise: Promise<PngModule> | null = null;

function getModule(): Promise<PngModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const [decodeModule, encodeModule] = await Promise.all([
        import("@jsquash/png/decode"),
        import("@jsquash/png/encode"),
      ]);
      return {
        decode: decodeModule.default,
        encode: encodeModule.default,
      };
    })();
  }
  return modulePromise;
}

/**
 * Decodes a PNG ArrayBuffer into an ImageData object (8-bit RGBA).
 *
 * @param buffer - Raw PNG file bytes (e.g. from File.arrayBuffer())
 * @returns Decoded RGBA ImageData ready for canvas or re-encoding
 */
export async function decodePng(buffer: ArrayBuffer): Promise<ImageData> {
  try {
    const { decode } = await getModule();
    return await decode(buffer, { bitDepth: 8 });
  } catch (err) {
    throw new Error(
      `PNG decode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Encodes an ImageData object into a lossless PNG Blob (8-bit).
 *
 * @param imageData - Source RGBA pixel data (width × height)
 * @returns PNG Blob ready for download or further processing
 */
export async function encodePng(imageData: ImageData): Promise<Blob> {
  try {
    const { encode } = await getModule();
    const buffer = await encode(imageData, { bitDepth: 8 });
    return new Blob([buffer], { type: "image/png" });
  } catch (err) {
    throw new Error(
      `PNG encode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
