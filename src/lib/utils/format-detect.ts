function readBytes(file: File, byteCount: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(new Uint8Array(reader.result as ArrayBuffer));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file.slice(0, byteCount));
  });
}

function matchBytes(bytes: Uint8Array, offset: number, ...values: number[]): boolean {
  return values.every((v, i) => bytes[offset + i] === v);
}

function matchAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function fromMagicBytes(bytes: Uint8Array): string | null {
  // JPEG: FF D8 FF
  if (matchBytes(bytes, 0, 0xff, 0xd8, 0xff)) return "jpeg";

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (matchBytes(bytes, 0, 0x89, 0x50, 0x4e, 0x47)) return "png";

  // GIF: 47 49 46 38 (GIF8)
  if (matchBytes(bytes, 0, 0x47, 0x49, 0x46)) return "gif";

  // WebP: RIFF????WEBP
  if (matchAscii(bytes, 0, "RIFF") && matchAscii(bytes, 8, "WEBP")) return "webp";

  // BMP: 42 4D
  if (matchBytes(bytes, 0, 0x42, 0x4d)) return "bmp";

  // TIFF: little-endian (49 49 2A 00) or big-endian (4D 4D 00 2A)
  if (matchBytes(bytes, 0, 0x49, 0x49, 0x2a, 0x00)) return "tiff";
  if (matchBytes(bytes, 0, 0x4d, 0x4d, 0x00, 0x2a)) return "tiff";

  // AVIF / HEIC: ISO Base Media File Format — ftyp box at byte 4
  // Box size (4 bytes) + "ftyp" + brand (4 bytes) at offset 8
  if (matchAscii(bytes, 4, "ftyp")) {
    const brand =
      String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();

    if (brand.startsWith("avif") || brand.startsWith("avis")) return "avif";
    if (brand.startsWith("heic") || brand.startsWith("heix")) return "heic";

    // Minor brands check at offset 16+ (compatible brands)
    const compatible = String.fromCharCode(...bytes.slice(16)).toLowerCase();
    if (compatible.includes("avif") || compatible.includes("avis")) return "avif";
    if (compatible.includes("heic") || compatible.includes("heix")) return "heic";
  }

  return null;
}

function fromExtension(file: File): string {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    jpg: "jpeg",
    jpeg: "jpeg",
    png: "png",
    gif: "gif",
    webp: "webp",
    avif: "avif",
    heic: "heic",
    heif: "heic",
    bmp: "bmp",
    tif: "tiff",
    tiff: "tiff",
    jxl: "jxl",
    qoi: "qoi",
  };
  return map[ext] ?? ext;
}

export async function detectImageFormat(file: File): Promise<string> {
  try {
    const bytes = await readBytes(file, 16);
    return fromMagicBytes(bytes) ?? fromExtension(file);
  } catch {
    return fromExtension(file);
  }
}
