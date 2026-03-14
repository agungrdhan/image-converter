/**
 * GIF decode-only codec — uses the browser's native Canvas API.
 *
 * GIF encoding is out of scope for the MVP. Decoding is handled entirely
 * by the browser: we create an Object URL from the buffer, load it into
 * an Image element, draw the first frame onto an OffscreenCanvas, and
 * read back the RGBA ImageData. No WASM or third-party library required.
 *
 * Note: only the first frame of animated GIFs is decoded.
 */

/**
 * Decodes a GIF ArrayBuffer into an ImageData object via the Canvas API.
 *
 * @param buffer - Raw GIF file bytes (e.g. from File.arrayBuffer())
 * @returns Decoded RGBA ImageData of the first frame
 */
export async function decodeGif(buffer: ArrayBuffer): Promise<ImageData> {
  const blob = new Blob([buffer], { type: "image/gif" });
  const url = URL.createObjectURL(blob);

  try {
    const imageData = await new Promise<ImageData>((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        if (img.naturalWidth === 0 || img.naturalHeight === 0) {
          reject(new Error("GIF decoded to zero-size image"));
          return;
        }

        try {
          const canvas = new OffscreenCanvas(img.naturalWidth, img.naturalHeight);
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("failed to get 2D context from OffscreenCanvas"));
            return;
          }
          ctx.drawImage(img, 0, 0);
          resolve(ctx.getImageData(0, 0, canvas.width, canvas.height));
        } catch (e) {
          reject(e);
        }
      };

      img.onerror = () =>
        reject(new Error("browser failed to load GIF — file may be corrupt"));

      img.src = url;
    });

    return imageData;
  } catch (err) {
    throw new Error(
      `GIF decode failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
