/**
 * Renders the "Grainy peach" preset with the app's own gradient engine and writes the
 * social share image (1200 × 630) to src/app/opengraph-image.jpg and twitter-image.jpg.
 *
 *   npx tsx scripts/generate-og.mts
 *
 * PNG is encoded here; JPEG conversion uses macOS `sips` (keeps grain while staying small).
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deflateSync } from "node:zlib";

// The renderer targets the browser's ImageData; a tiny stand-in is all it needs.
(globalThis as Record<string, unknown>).ImageData = class {
  data: Uint8ClampedArray;
  constructor(public width: number, public height: number) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }
};

const root = resolve(import.meta.dirname, "..");
const { renderDesign } = await import(join(root, "src/lib/gradient/render.ts"));
const { presets } = await import(join(root, "src/lib/gradient/presets.ts"));

const WIDTH = 1200;
const HEIGHT = 630;
const preset = presets.find((p: { id: string }) => p.id === "grainy-peach");
if (!preset) throw new Error("Grainy peach preset not found");

const image = renderDesign(preset.design, WIDTH, HEIGHT);

function crc32(buf: Buffer) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(rgba: Uint8ClampedArray, w: number, h: number) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const work = mkdtempSync(join(tmpdir(), "tintlab-og-"));
const png = join(work, "og.png");
const jpg = join(work, "og.jpg");
writeFileSync(png, encodePng(image.data, WIDTH, HEIGHT));
execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "90", png, "--out", jpg], { stdio: "ignore" });

for (const name of ["opengraph-image.jpg", "twitter-image.jpg"]) copyFileSync(jpg, join(root, "src/app", name));
console.log(`Wrote src/app/opengraph-image.jpg and twitter-image.jpg (${WIDTH}×${HEIGHT}) from "${preset.name}"`);
