// Image → gradient. Fits several gradient models to a downsampled image in OKLab,
// keeps the one with the lowest residual, then simplifies its color profile into stops.

import { labDistance, oklabToRgb, rgbToHex, rgbToOklab, type Lab } from "./color";
import type { GradientDesign, GradientStop } from "./types";

type Pixels = { u: Float32Array; v: Float32Array; lab: Float32Array; count: number; width: number; height: number };

export type ExtractionResult = {
  model: string;
  confidence: number;
  design: Partial<GradientDesign>;
};

const ANALYSIS_SIZE = 96;

export async function loadImageData(src: string): Promise<ImageData> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  const ratio = Math.min(1, ANALYSIS_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(2, Math.round(img.naturalWidth * ratio));
  const h = Math.max(2, Math.round(img.naturalHeight * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

function toPixels(image: ImageData): Pixels {
  const { width, height, data } = image;
  const n = width * height;
  const u = new Float32Array(n), v = new Float32Array(n), lab = new Float32Array(n * 3);
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 16) continue; // ignore transparent pixels
      const l = rgbToOklab([data[i], data[i + 1], data[i + 2]]);
      u[count] = (x + 0.5) / width;
      v[count] = (y + 0.5) / height;
      lab[count * 3] = l[0];
      lab[count * 3 + 1] = l[1];
      lab[count * 3 + 2] = l[2];
      count++;
    }
  }
  return { u, v, lab, count, width, height };
}

type Field = (u: number, v: number) => number;

function binProfile(px: Pixels, field: Field, bins: number) {
  const sums = new Float64Array(bins * 3), counts = new Uint32Array(bins);
  const idx = new Uint16Array(px.count);
  for (let i = 0; i < px.count; i++) {
    const t = field(px.u[i], px.v[i]);
    const b = Math.min(bins - 1, Math.max(0, Math.floor(t * bins)));
    idx[i] = b;
    counts[b]++;
    sums[b * 3] += px.lab[i * 3];
    sums[b * 3 + 1] += px.lab[i * 3 + 1];
    sums[b * 3 + 2] += px.lab[i * 3 + 2];
  }
  const means: (Lab | null)[] = [];
  for (let b = 0; b < bins; b++) {
    means.push(counts[b] ? [sums[b * 3] / counts[b], sums[b * 3 + 1] / counts[b], sums[b * 3 + 2] / counts[b]] : null);
  }
  let err = 0;
  for (let i = 0; i < px.count; i++) {
    const m = means[idx[i]]!;
    const dl = px.lab[i * 3] - m[0], da = px.lab[i * 3 + 1] - m[1], db = px.lab[i * 3 + 2] - m[2];
    err += dl * dl + da * da + db * db;
  }
  return { means, counts, error: err / Math.max(1, px.count) };
}

function totalVariance(px: Pixels): number {
  let m0 = 0, m1 = 0, m2 = 0;
  for (let i = 0; i < px.count; i++) {
    m0 += px.lab[i * 3];
    m1 += px.lab[i * 3 + 1];
    m2 += px.lab[i * 3 + 2];
  }
  m0 /= px.count; m1 /= px.count; m2 /= px.count;
  let e = 0;
  for (let i = 0; i < px.count; i++) {
    const a = px.lab[i * 3] - m0, b = px.lab[i * 3 + 1] - m1, c = px.lab[i * 3 + 2] - m2;
    e += a * a + b * b + c * c;
  }
  return e / Math.max(1, px.count);
}

function linearField(angle: number, w: number, h: number): Field {
  const rad = (angle * Math.PI) / 180;
  const sin = Math.sin(rad), cos = Math.cos(rad);
  const len = Math.abs(w * sin) + Math.abs(h * cos);
  return (u, v) => ((u - 0.5) * w * sin - (v - 0.5) * h * cos) / len + 0.5;
}

function radialField(cx: number, cy: number, w: number, h: number): Field {
  const far = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => Math.hypot((x - cx) * w, (y - cy) * h)));
  return (u, v) => Math.hypot((u - cx) * w, (v - cy) * h) / far;
}

function angularField(cx: number, cy: number, w: number, h: number): Field {
  return (u, v) => {
    const deg = (Math.atan2((u - cx) * (w / h), -(v - cy)) * 180) / Math.PI;
    return ((deg % 360) + 360) % 360 / 360;
  };
}

/** Fills empty bins and lightly smooths a binned profile. */
function cleanProfile(means: (Lab | null)[]): Lab[] {
  const filled: Lab[] = [];
  const known = means.map((m, i) => (m ? i : -1)).filter((i) => i >= 0);
  if (known.length === 0) return [[0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < means.length; i++) {
    if (means[i]) {
      filled.push(means[i]!);
      continue;
    }
    const prev = [...known].reverse().find((k) => k < i);
    const next = known.find((k) => k > i);
    if (prev === undefined) filled.push(means[next!]!);
    else if (next === undefined) filled.push(means[prev]!);
    else {
      const f = (i - prev) / (next - prev);
      const a = means[prev]!, b = means[next]!;
      filled.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
    }
  }
  return filled.map((m, i) => {
    const a = filled[Math.max(0, i - 1)], c = filled[Math.min(filled.length - 1, i + 1)];
    return [(a[0] + 2 * m[0] + c[0]) / 4, (a[1] + 2 * m[1] + c[1]) / 4, (a[2] + 2 * m[2] + c[2]) / 4] as Lab;
  });
}

/** Greedy stop placement: keep inserting the profile sample with the largest interpolation error. */
function profileToStops(profile: Lab[], maxStops: number, space: "oklab" | "srgb" = "oklab", tolerance = 0.014): GradientStop[] {
  const rgbs = profile.map((p) => oklabToRgb(p));
  const n = profile.length;
  const tAt = (k: number) => (k === 0 ? 0 : k === n - 1 ? 1 : (k + 0.5) / n);
  const picked = [0, n - 1];
  while (picked.length < maxStops) {
    picked.sort((a, b) => a - b);
    let worst = -1, worstErr = 0;
    for (let s = 0; s < picked.length - 1; s++) {
      const a = picked[s], b = picked[s + 1];
      for (let k = a + 1; k < b; k++) {
        const f = (k - a) / (b - a);
        let interp: Lab;
        if (space === "srgb") {
          const ra = rgbs[a], rb = rgbs[b];
          interp = rgbToOklab([ra[0] + (rb[0] - ra[0]) * f, ra[1] + (rb[1] - ra[1]) * f, ra[2] + (rb[2] - ra[2]) * f]);
        } else {
          const pa = profile[a], pb = profile[b];
          interp = [pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f, pa[2] + (pb[2] - pa[2]) * f];
        }
        const e = labDistance(interp, profile[k]);
        if (e > worstErr) {
          worstErr = e;
          worst = k;
        }
      }
    }
    if (worst < 0 || worstErr < tolerance) break;
    picked.push(worst);
  }
  return picked
    .sort((a, b) => a - b)
    .map((k) => ({ color: rgbToHex(oklabToRgb(profile[k])), position: `${Math.round(tAt(k) * 1000) / 10}%` }));
}

/** Fits stops in both blend spaces and keeps whichever needs fewer stops (sRGB wins ties, like most source art). */
function fitStops(profile: Lab[], maxStops: number): { stops: GradientStop[]; colorSpace: "srgb" | "oklab" } {
  const srgb = profileToStops(profile, maxStops, "srgb");
  const oklab = profileToStops(profile, maxStops, "oklab");
  return oklab.length < srgb.length ? { stops: oklab, colorSpace: "oklab" } : { stops: srgb, colorSpace: "srgb" };
}

export function extractGradient(image: ImageData, maxStops = 5): ExtractionResult {
  const px = toPixels(image);
  const { width: w, height: h } = px;
  const variance = Math.max(1e-6, totalVariance(px));
  const BINS = 24;

  type Candidate = { kind: "linear" | "radial" | "angular"; field: Field; error: number; angle?: number; cx?: number; cy?: number };
  const candidates: Candidate[] = [];

  for (let a = 0; a < 180; a += 7.5) {
    const field = linearField(a, w, h);
    candidates.push({ kind: "linear", field, angle: a, error: binProfile(px, field, BINS).error });
  }
  const centers = [[0.5, 0.5], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5], [0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.75], [0.5, 0.25]];
  for (const [cx, cy] of centers) {
    const field = radialField(cx, cy, w, h);
    // Simpler models win ties.
    candidates.push({ kind: "radial", field, cx, cy, error: binProfile(px, field, BINS).error * 1.1 });
  }
  {
    const field = angularField(0.5, 0.5, w, h);
    candidates.push({ kind: "angular", field, cx: 0.5, cy: 0.5, error: binProfile(px, field, BINS).error * 1.2 });
  }
  candidates.sort((a, b) => a.error - b.error);
  const best = candidates[0];

  // Horizon detection: a strong, isolated jump in the vertical profile.
  const rows = binProfile(px, (_u, v) => v, h).means;
  const rowProfile = cleanProfile(rows);
  const jumps = rowProfile.slice(1).map((m, i) => labDistance(m, rowProfile[i]));
  const sortedJumps = [...jumps].sort((a, b) => a - b);
  const median = sortedJumps[Math.floor(sortedJumps.length / 2)] ?? 0;
  let jumpAt = -1, jumpSize = 0;
  jumps.forEach((j, i) => {
    const pos = (i + 1) / h;
    if (pos > 0.1 && pos < 0.9 && j > jumpSize) {
      jumpSize = j;
      jumpAt = i + 1;
    }
  });
  if (jumpAt > 0 && jumpSize > 0.05 && jumpSize > median * 5) {
    const hy = jumpAt / h;
    const skyPx = binProfile(px, (_u, v) => (v < hy ? (v / hy) * 0.5 : 0.5 + ((v - hy) / (1 - hy)) * 0.5), 32);
    if (skyPx.error < best.error * 0.92) {
      const half = Math.max(2, Math.ceil(maxStops / 2) + 1);
      const sky = binProfile(px, (_u, v) => (v < hy ? (v / hy) * (32 / 33) : 1), 33);
      const ground = binProfile(px, (_u, v) => (v >= hy ? ((v - hy) / (1 - hy)) * (32 / 33) : 1), 33);
      return {
        model: `Horizon at ${Math.round(hy * 100)}%`,
        confidence: Math.max(0, Math.min(1, 1 - skyPx.error / variance)),
        design: {
          mode: "horizon",
          horizon: Math.round(hy * 1000) / 10,
          softness: 0,
          sky: profileToStops(cleanProfile(sky.means.slice(0, 32)), half, "srgb"),
          ground: profileToStops(cleanProfile(ground.means.slice(0, 32)), half, "srgb"),
          hueOffset: 0,
          saturation: 100,
          colorSpace: "srgb",
        },
      };
    }
  }

  // Photos and soft wallpapers don't follow one axis well: describe them as a mesh of color blobs.
  const bestConfidence = 1 - best.error / variance;
  if (bestConfidence < 0.8) {
    const mesh = fitMesh(px, Math.max(3, Math.min(8, maxStops + 1)));
    return {
      model: `Mesh · ${mesh.points.length} blobs`,
      confidence: mesh.confidence,
      design: { mode: "mesh", mesh: mesh.points, meshBase: mesh.base, warp: 25, blend: 100, hueOffset: 0, saturation: 100, colorSpace: "oklab" },
    };
  }

  const PROFILE_BINS = 48;
  let profile = cleanProfile(binProfile(px, best.field, PROFILE_BINS).means);
  const confidence = Math.max(0, Math.min(1, 1 - best.error / variance));
  const fitted = fitStops(profile, maxStops);
  const common = { hueOffset: 0, saturation: 100, colorSpace: fitted.colorSpace, scale: 100 };

  if (best.kind === "linear") {
    let angle = best.angle!;
    // Express direction so it reads top→bottom / left→right where possible.
    if (angle < 90) {
      angle += 180;
      profile = [...profile].reverse();
    }
    return {
      model: `Linear ${angle}°`,
      confidence,
      design: { ...common, mode: "free", gradientType: "linear", angle, stops: fitStops(profile, maxStops).stops },
    };
  }
  if (best.kind === "radial") {
    return {
      model: `Radial from ${Math.round(best.cx! * 100)}%, ${Math.round(best.cy! * 100)}%`,
      confidence,
      design: {
        ...common,
        mode: "free",
        gradientType: "radial",
        centerX: best.cx! * 100,
        centerY: best.cy! * 100,
        stops: fitted.stops,
      },
    };
  }
  return {
    model: "Angular",
    confidence,
    design: { ...common, mode: "free", gradientType: "angular", angle: 0, centerX: 50, centerY: 50, stops: fitted.stops },
  };
}

/** Picks the most distinctive cells of a 4×4 grid as soft blobs over the image's mean color. */
function fitMesh(px: Pixels, count: number) {
  const G = 4;
  const sums = Array.from({ length: G * G }, () => [0, 0, 0, 0]);
  const all = [0, 0, 0];
  for (let i = 0; i < px.count; i++) {
    const cell = Math.min(G - 1, Math.floor(px.v[i] * G)) * G + Math.min(G - 1, Math.floor(px.u[i] * G));
    for (let c = 0; c < 3; c++) {
      sums[cell][c] += px.lab[i * 3 + c];
      all[c] += px.lab[i * 3 + c];
    }
    sums[cell][3]++;
  }
  const mean: Lab = [all[0] / px.count, all[1] / px.count, all[2] / px.count];
  const cells = sums
    .map((s, idx) => ({
      idx,
      lab: (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : mean) as Lab,
    }))
    .map((c) => ({ ...c, score: labDistance(c.lab, mean) }));
  // Greedy: pick cells far from the mean and from each other.
  const picked: typeof cells = [];
  while (picked.length < count && picked.length < cells.length) {
    let best = cells[0], bestScore = -1;
    for (const c of cells) {
      if (picked.includes(c)) continue;
      const sep = picked.length ? Math.min(...picked.map((p) => labDistance(p.lab, c.lab))) : 1;
      const score = c.score * 0.5 + sep;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    picked.push(best);
  }
  const spread = picked.reduce((acc, c) => acc + c.score, 0) / Math.max(1, picked.length);
  return {
    base: rgbToHex(oklabToRgb(mean)),
    confidence: Math.min(0.95, 0.6 + spread),
    points: picked.map((c) => ({
      x: Math.round(((c.idx % G) + 0.5) * (100 / G)),
      y: Math.round((Math.floor(c.idx / G) + 0.5) * (100 / G)),
      color: rgbToHex(oklabToRgb(c.lab)),
      radius: 30,
    })),
  };
}
