/**
 * QOI codec wrapper — lazy-loaded singleton around @jsquash/qoi.
 *
 * QOI (Quite OK Image format) is always lossless, so encode() takes
 * no quality parameter. The WASM module is imported and initialised
 * only on the first call, then cached for all subsequent calls.
 */

type QoiModule = {
  decode: typeof import("@jsquash/qoi/decode").default;
  encode: typeof import("@jsquash/qoi/encode").default;
};

let modulePromise: Promise<QoiModule> | null = null;

function getModule(): Promise<QoiModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const [{ default: decode }, { default: encode }] = await Promise.all([
        import("@jsquash/qoi/decode"),
        import("@jsquash/qoi/encode"),
      ]);
      return { decode, encode };
    })();
  }
  return modulePromise;
}

/**
 * Decodes a QOI ArrayBuffer into an ImageData object.
 *
 * @param buffer - Raw QOI file bytes (e.g. from File.arrayBuffer())
 * @returns Decoded RGBA ImageData ready for canvas or re-encoding
 */
export async function decodeQoi(buffer: ArrayBuffer): Promise<ImageData> {
  try {
    const { decode } = await getModule();
    return await decode(buffer);
  } catch (err) {
    throw new Error(
      `QOI decode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Encodes an ImageData object into a lossless QOI Blob.
 *
 * @param imageData - Source RGBA pixel data (width × height)
 * @returns QOI Blob ready for download or further processing
 */
export async function encodeQoi(imageData: ImageData): Promise<Blob> {
  try {
    const { encode } = await getModule();
    const buffer = await encode(imageData);
    return new Blob([buffer], { type: "image/qoi" });
  } catch (err) {
    throw new Error(
      `QOI encode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
