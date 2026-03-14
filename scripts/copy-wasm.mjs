/**
 * Copies all @jsquash WASM binaries from node_modules into public/wasm/
 * with clear, consistent filenames. Run automatically via postinstall.
 *
 * Actual paths discovered from node_modules (not all under codec/pkg/):
 *   @jsquash/jpeg  → codec/enc|dec/
 *   @jsquash/webp  → codec/enc|dec/
 *   @jsquash/avif  → codec/enc|dec/
 *   @jsquash/jxl   → codec/enc|dec/
 *   @jsquash/qoi   → codec/enc|dec/
 *   @jsquash/png   → codec/pkg/
 *   @jsquash/oxipng → codec/pkg/ and codec/pkg-parallel/
 *   @jsquash/resize → lib/resize/pkg/, lib/hqx/pkg/, lib/magic-kernel/pkg/
 */

import { copyFileSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const nm = join(root, "node_modules");
const dest = join(root, "public", "wasm");

mkdirSync(dest, { recursive: true });

const files = [
  // JPEG (mozjpeg)
  ["@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm",          "mozjpeg_enc.wasm"],
  ["@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm",          "mozjpeg_dec.wasm"],

  // PNG
  ["@jsquash/png/codec/pkg/squoosh_png_bg.wasm",        "png_enc.wasm"],

  // OxiPNG (PNG optimiser — single-threaded + multi-threaded)
  ["@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm",          "oxipng.wasm"],
  ["@jsquash/oxipng/codec/pkg-parallel/squoosh_oxipng_bg.wasm", "oxipng_mt.wasm"],

  // WebP
  ["@jsquash/webp/codec/enc/webp_enc.wasm",             "webp_enc.wasm"],
  ["@jsquash/webp/codec/enc/webp_enc_simd.wasm",        "webp_enc_simd.wasm"],
  ["@jsquash/webp/codec/dec/webp_dec.wasm",             "webp_dec.wasm"],

  // AVIF
  ["@jsquash/avif/codec/enc/avif_enc.wasm",             "avif_enc.wasm"],
  ["@jsquash/avif/codec/enc/avif_enc_mt.wasm",          "avif_enc_mt.wasm"],
  ["@jsquash/avif/codec/dec/avif_dec.wasm",             "avif_dec.wasm"],

  // JPEG XL
  ["@jsquash/jxl/codec/enc/jxl_enc.wasm",              "jxl_enc.wasm"],
  ["@jsquash/jxl/codec/enc/jxl_enc_mt.wasm",           "jxl_enc_mt.wasm"],
  ["@jsquash/jxl/codec/enc/jxl_enc_mt_simd.wasm",      "jxl_enc_mt_simd.wasm"],
  ["@jsquash/jxl/codec/dec/jxl_dec.wasm",              "jxl_dec.wasm"],

  // QOI
  ["@jsquash/qoi/codec/enc/qoi_enc.wasm",              "qoi_enc.wasm"],
  ["@jsquash/qoi/codec/dec/qoi_dec.wasm",              "qoi_dec.wasm"],

  // Resize
  ["@jsquash/resize/lib/resize/pkg/squoosh_resize_bg.wasm",            "resize.wasm"],
  ["@jsquash/resize/lib/hqx/pkg/squooshhqx_bg.wasm",                   "resize_hqx.wasm"],
  ["@jsquash/resize/lib/magic-kernel/pkg/jsquash_magic_kernel_bg.wasm","resize_magic_kernel.wasm"],
];

let copied = 0;
let skipped = 0;

for (const [src, name] of files) {
  const srcPath = join(nm, src);
  const destPath = join(dest, name);
  try {
    copyFileSync(srcPath, destPath);
    console.log(`  ✓  ${name}`);
    copied++;
  } catch {
    console.warn(`  ⚠  Skipped (not found): ${src}`);
    skipped++;
  }
}

console.log(`\nWASM copy complete: ${copied} copied, ${skipped} skipped → public/wasm/`);
