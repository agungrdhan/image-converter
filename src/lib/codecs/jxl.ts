/**
 * JPEG XL codec wrapper — lazy-loaded singleton around @jsquash/jxl.
 *
 * The WASM module is imported and initialised only on the first call,
 * then cached for all subsequent calls.
 *
 * Quality note: the quality value received here is pre-mapped by the
 * caller (quality-mapping.ts). It is passed directly to the encoder
 * without further transformation.
 */

type JxlModule = {
  decode: typeof import("@jsquash/jxl/decode").default;
  encode: typeof import("@jsquash/jxl/encode").default;
};

let modulePromise: Promise<JxlModule> | null = null;

function getModule(): Promise<JxlModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const [{ default: decode }, { default: encode }] = await Promise.all([
        import("@jsquash/jxl/decode"),
        import("@jsquash/jxl/encode"),
      ]);
      return { decode, encode };
    })();
  }
  return modulePromise;
}

/**
 * Decodes a JPEG XL ArrayBuffer into an ImageData object.
 *
 * @param buffer - Raw JXL file bytes (e.g. from File.arrayBuffer())
 * @returns Decoded RGBA ImageData ready for canvas or re-encoding
 */
export async function decodeJxl(buffer: ArrayBuffer): Promise<ImageData> {
  try {
    const { decode } = await getModule();
    return await decode(buffer);
  } catch (err) {
    throw new Error(
      `JXL decode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

/**
 * Encodes an ImageData object into a JPEG XL Blob.
 *
 * @param imageData - Source RGBA pixel data (width × height)
 * @param quality   - Pre-mapped quality value (passed directly to the encoder)
 * @returns JXL Blob ready for download or further processing
 */
export async function encodeJxl(
  imageData: ImageData,
  quality: number,
): Promise<Blob> {
  try {
    const { encode } = await getModule();
    const buffer = await encode(imageData, { quality });
    return new Blob([buffer], { type: "image/jxl" });
  } catch (err) {
    throw new Error(
      `JXL encode failed (quality=${quality}): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
