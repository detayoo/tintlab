import { clamp, hexToRgb, oklabToRgb, rgbToOklab, shiftHue, type RGB } from "./color";
import type { ColorSpace, GradientDesign, GradientStop } from "./types";
import { renderMesh, applyFrost, applyGlass } from "./mesh";

export type ResolvedStop = { color: string; rgb: RGB; alpha: number; t: number };

export const parsePosition = (position: string) => {
  const v = Number.parseFloat(position);
  return Number.isFinite(v) ? clamp(v / 100) : 0;
};

export const formatPosition = (t: number) => `${Math.round(clamp(t) * 1000) / 10}%`;

/** Applies the design's global hue / saturation adjustments and sorts stops. */
export function resolveStops(stops: readonly GradientStop[], design: Pick<GradientDesign, "hueOffset" | "saturation">): ResolvedStop[] {
  const resolved = stops
    .map((stop) => {
      const color = shiftHue(stop.color, design.hueOffset, design.saturation / 100);
      return {
        color,
        rgb: hexToRgb(color),
        alpha: clamp((stop.opacity ?? 100) / 100),
        t: parsePosition(stop.position),
      };
    })
    .sort((a, b) => a.t - b.t);
  if (resolved.length === 0) resolved.push({ color: "#000000", rgb: [0, 0, 0], alpha: 1, t: 0 });
  return resolved;
}

export const LUT_SIZE = 1024;

/** Pre-samples a gradient into a lookup table of premultiplied RGBA floats. */
export function buildLut(stops: readonly ResolvedStop[], space: ColorSpace): Float32Array {
  const lut = new Float32Array(LUT_SIZE * 4);
  const labs = stops.map((s) => rgbToOklab(s.rgb));
  for (let i = 0; i < LUT_SIZE; i++) {
    const t = i / (LUT_SIZE - 1);
    let hi = stops.findIndex((s) => s.t >= t);
    if (hi === -1) hi = stops.length - 1;
    const lo = Math.max(0, t <= stops[0].t ? 0 : hi - 1);
    if (t <= stops[0].t) hi = 0;
    const a = stops[lo], b = stops[hi];
    const span = b.t - a.t;
    const f = span <= 0 ? (t >= b.t ? 1 : 0) : clamp((t - a.t) / span);
    const alpha = a.alpha + (b.alpha - a.alpha) * f;
    let rgb: RGB;
    if (space === "oklab") {
      const la = labs[lo], lb = labs[hi];
      rgb = oklabToRgb([la[0] + (lb[0] - la[0]) * f, la[1] + (lb[1] - la[1]) * f, la[2] + (lb[2] - la[2]) * f]);
      lut[i * 4] = rgb[0] * alpha;
      lut[i * 4 + 1] = rgb[1] * alpha;
      lut[i * 4 + 2] = rgb[2] * alpha;
    } else {
      // Premultiplied interpolation, matching CSS gradients.
      for (let c = 0; c < 3; c++) {
        const pa = a.rgb[c] * a.alpha, pb = b.rgb[c] * b.alpha;
        lut[i * 4 + c] = pa + (pb - pa) * f;
      }
    }
    lut[i * 4 + 3] = alpha;
  }
  return lut;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  if (e1 <= e0) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

export function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295 - 0.5;
}

/** Returns a function mapping normalized (u, v) in [0,1] to gradient t for free / repeating modes. */
export function makeFieldFn(design: GradientDesign, width: number, height: number): (u: number, v: number) => number {
  const scale = Math.max(design.scale, 1) / 100;
  const cx = design.centerX / 100, cy = design.centerY / 100;
  const aspect = width / height;
  let fn: (u: number, v: number) => number;
  switch (design.gradientType) {
    case "linear": {
      const rad = (design.angle * Math.PI) / 180;
      const sin = Math.sin(rad), cos = Math.cos(rad);
      const len = Math.abs(width * sin) + Math.abs(height * cos);
      fn = (u, v) => (((u - 0.5) * width * sin - (v - 0.5) * height * cos) / len) / scale + 0.5;
      break;
    }
    case "radial": {
      const corners = [[0, 0], [1, 0], [0, 1], [1, 1]];
      const far = Math.max(...corners.map(([x, y]) => Math.hypot((x - cx) * width, (y - cy) * height)));
      fn = (u, v) => Math.hypot((u - cx) * width, (v - cy) * height) / (far * scale);
      break;
    }
    case "angular": {
      const from = design.angle;
      fn = (u, v) => {
        const deg = (Math.atan2((u - cx) * aspect, -(v - cy)) * 180) / Math.PI;
        return ((((deg - from) % 360) + 360) % 360) / 360;
      };
      break;
    }
    case "diamond": {
      fn = (u, v) => (Math.abs(u - cx) * 2 + Math.abs(v - cy) * 2) / scale;
      break;
    }
  }
  if (design.mode !== "repeating" || design.repeats <= 1) return fn;
  const n = design.repeats;
  return (u, v) => {
    const t = fn(u, v) * n;
    if (design.mirror) {
      const m = ((t % 2) + 2) % 2;
      return m > 1 ? 2 - m : m;
    }
    return t - Math.floor(t);
  };
}

export type RenderOptions = { grainScale?: number };

/** Renders a design into an RGBA pixel buffer. Used for both previews and exports. */
export function renderDesign(design: GradientDesign, width: number, height: number, options: RenderOptions = {}): ImageData {
  const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
  const image = design.mode === "mesh" ? renderMesh(design, w, h, options) : renderBase(design, w, h, options);
  if (design.frost?.show) applyFrost(image, design);
  if (design.glass?.show) applyGlass(image, design);
  return image;
}

function renderBase(design: GradientDesign, w: number, h: number, options: RenderOptions): ImageData {
  const image = new ImageData(w, h);
  const data = image.data;
  const grain = (design.grain / 100) * 90 * (options.grainScale ?? 1);
  const last = LUT_SIZE - 1;

  const write = (i: number, lut: Float32Array, t: number, x: number, y: number) => {
    const k = Math.round(clamp(t) * last) * 4;
    const noise = hash(x, y);
    const n = noise * grain + noise * 1.2; // grain + light dither against banding
    const a = lut[k + 3];
    if (a <= 0) {
      data[i + 3] = 0;
      return;
    }
    data[i] = lut[k] / a + n;
    data[i + 1] = lut[k + 1] / a + n;
    data[i + 2] = lut[k + 2] / a + n;
    data[i + 3] = a * 255;
  };

  if (design.mode === "horizon") {
    const sky = buildLut(resolveStops(design.sky, design), design.colorSpace);
    const ground = buildLut(resolveStops(design.ground, design), design.colorSpace);
    const hy = clamp(design.horizon / 100);
    const soft = (design.softness / 100) * 0.5;
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h;
      const ts = hy > 0 ? v / hy : 1;
      const tg = hy < 1 ? (v - hy) / (1 - hy) : 0;
      const mix = soft > 0 ? smoothstep(hy - soft / 2, hy + soft / 2, v) : v < hy ? 0 : 1;
      const ks = Math.round(clamp(ts) * last) * 4;
      const kg = Math.round(clamp(tg) * last) * 4;
      // Blend rows once, then fill the row.
      const row = new Float32Array(4);
      for (let c = 0; c < 4; c++) row[c] = sky[ks + c] * (1 - mix) + ground[kg + c] * mix;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const noise = hash(x, y);
        const n = noise * grain + noise * 1.2;
        const a = row[3];
        if (a <= 0) {
          data[i + 3] = 0;
          continue;
        }
        data[i] = row[0] / a + n;
        data[i + 1] = row[1] / a + n;
        data[i + 2] = row[2] / a + n;
        data[i + 3] = a * 255;
      }
    }
    return image;
  }

  const lut = buildLut(resolveStops(design.stops, design), design.colorSpace);
  const field = makeFieldFn(design, w, h);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      write((y * w + x) * 4, lut, field((x + 0.5) / w, v), x, y);
    }
  }
  return image;
}

/** City name from the viewer's time zone, e.g. "Africa/Lagos" → "Lagos". */
export function localCity(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
    return zone.split("/").pop()?.replace(/_/g, " ") || "Local";
  } catch {
    return "Local";
  }
}

export function localTime(date = new Date()): string {
  const h = date.getHours(), m = date.getMinutes();
  return `${h % 12 || 12}.${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** The label strings for a design: one combined label by default, or a [left, right] pair. */
export function labelText(design: GradientDesign): string[] {
  const pair = labelPair(design);
  if (design.labels.count === 2) return pair;
  if (design.labels.source === "custom") return [pair[0]];
  return [pair.filter(Boolean).join(" · ")];
}

function labelPair(design: GradientDesign): [string, string] {
  const { labels } = design;
  if (labels.source === "custom") return [labels.city, labels.time];
  return [localCity(), localTime()];
}

/** Every color in a design, in order — shown beside frames on the canvas and copyable, never baked into exports. */
export function designSwatches(design: GradientDesign): { label: string; colors: string[] }[] {
  const adjust = (hex: string) => shiftHue(hex, design.hueOffset, design.saturation / 100);
  if (design.mode === "horizon") {
    return [
      { label: "Sky", colors: resolveStops(design.sky, design).map((s) => s.color) },
      { label: "Ground", colors: resolveStops(design.ground, design).map((s) => s.color) },
    ];
  }
  if (design.mode === "mesh") {
    return [
      { label: "Points", colors: design.mesh.map((p) => adjust(p.color)) },
      { label: "Base", colors: [adjust(design.meshBase)] },
    ];
  }
  return [{ label: "Stops", colors: resolveStops(design.stops, design).map((s) => s.color) }];
}

export function labelGeometry(design: GradientDesign, width: number, height: number) {
  const { labels } = design;
  const fontSize = (labels.size / 100) * Math.min(width, height);
  const lineY = design.mode === "horizon" ? design.horizon : labels.position;
  const top = (lineY / 100) * height + fontSize * 0.45;
  const inset = (labels.inset / 100) * width;
  return { fontSize, top, inset };
}

export function drawLabels(
  ctx: CanvasRenderingContext2D,
  design: GradientDesign,
  width: number,
  height: number,
  fontFamily = "system-ui, sans-serif",
) {
  const { labels } = design;
  if (!labels.show) return;
  const { fontSize, top, inset } = labelGeometry(design, width, height);
  ctx.save();
  ctx.fillStyle = labels.color;
  ctx.textBaseline = "top";
  ctx.font = `${labels.weight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = "left";
  const [left, right] = labelText(design);
  ctx.fillText(left ?? "", inset, top);
  ctx.textAlign = "right";
  if (right) ctx.fillText(right, width - inset, top);
  ctx.restore();
}
