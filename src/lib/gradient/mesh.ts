// Mesh (soft blob) gradients and the frosted-glass panel pass.

import { clamp, hexToRgb, oklabToRgb, rgbToOklab, shiftHue, type RGB } from "./color";
import { hash, type RenderOptions } from "./render";
import type { GradientDesign } from "./types";

type Blob = { x: number; y: number; inv2r2: number; c: [number, number, number] };

export function renderMesh(design: GradientDesign, w: number, h: number, options: RenderOptions): ImageData {
  const image = new ImageData(w, h);
  const data = image.data;
  const m = Math.min(w, h);
  const ax = w / m, ay = h / m; // aspect-corrected units: shorter side = 1
  const useLab = design.colorSpace === "oklab";
  const adjust = (hex: string): RGB => hexToRgb(shiftHue(hex, design.hueOffset, design.saturation / 100));
  const toSpace = (rgb: RGB): [number, number, number] => (useLab ? rgbToOklab(rgb) : rgb);
  const blend = Math.max(0.25, design.blend / 100);
  const blobs: Blob[] = design.mesh.map((p) => {
    const r = Math.max(0.01, (p.radius / 100) * blend);
    return { x: (p.x / 100) * ax, y: (p.y / 100) * ay, inv2r2: 1 / (2 * r * r), c: toSpace(adjust(p.color)) };
  });
  const base = toSpace(adjust(design.meshBase));
  const baseW = 0.06;
  const warp = (design.warp / 100) * 0.12;
  const grain = (design.grain / 100) * 90 * (options.grainScale ?? 1);

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      // Low-frequency domain warp gives blobs organic, non-circular edges.
      const wu = u + warp * (Math.sin(v * 6.1 + 1.3) * 0.6 + Math.sin((u + v) * 3.7 + 0.4) * 0.4);
      const wv = v + warp * (Math.sin(u * 5.3 + 2.1) * 0.6 + Math.sin((u - v) * 4.1 + 1.7) * 0.4);
      const px = wu * ax, py = wv * ay;
      let sw = baseW, c0 = base[0] * baseW, c1 = base[1] * baseW, c2 = base[2] * baseW;
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const dx = px - b.x, dy = py - b.y;
        const wt = Math.exp(-(dx * dx + dy * dy) * b.inv2r2);
        sw += wt;
        c0 += b.c[0] * wt;
        c1 += b.c[1] * wt;
        c2 += b.c[2] * wt;
      }
      let rgb: RGB;
      if (useLab) rgb = oklabToRgb([c0 / sw, c1 / sw, c2 / sw]);
      else rgb = [c0 / sw, c1 / sw, c2 / sw];
      const noise = hash(x, y);
      const n = noise * grain + noise * 1.2;
      const i = (y * w + x) * 4;
      data[i] = rgb[0] + n;
      data[i + 1] = rgb[1] + n;
      data[i + 2] = rgb[2] + n;
      data[i + 3] = 255;
    }
  }
  return image;
}

/** Three-pass box blur ≈ gaussian, in place on a float RGB buffer. */
function boxBlur(buf: Float32Array, w: number, h: number, radius: number) {
  if (radius < 1) return;
  const tmp = new Float32Array(buf.length);
  const pass = (src: Float32Array, dst: Float32Array, horizontal: boolean) => {
    const len = horizontal ? w : h, lines = horizontal ? h : w;
    const stride = horizontal ? 3 : w * 3, lineStep = horizontal ? w * 3 : 3;
    const norm = 1 / (radius * 2 + 1);
    for (let l = 0; l < lines; l++) {
      const start = l * lineStep;
      for (let c = 0; c < 3; c++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) acc += src[start + clamp(k, 0, len - 1) * stride + c];
        for (let k = 0; k < len; k++) {
          dst[start + k * stride + c] = acc * norm;
          const add = Math.min(len - 1, k + radius + 1), sub = Math.max(0, k - radius);
          acc += src[start + add * stride + c] - src[start + sub * stride + c];
        }
      }
    }
  };
  for (let i = 0; i < 3; i++) {
    pass(buf, tmp, true);
    pass(tmp, buf, false);
  }
}

/** Signed distance to a rounded rectangle centered at the origin. */
function sdRoundRect(px: number, py: number, hw: number, hh: number, r: number) {
  const qx = Math.abs(px) - hw + r, qy = Math.abs(py) - hh + r;
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

export function glassRect(design: GradientDesign, w: number, h: number) {
  const g = design.glass;
  const m = Math.min(w, h);
  return {
    x0: (g.x / 100) * w,
    y0: (g.y / 100) * h,
    x1: ((g.x + g.width) / 100) * w,
    y1: ((g.y + g.height) / 100) * h,
    r: (g.radius / 100) * m,
    blur: (g.blur / 100) * m,
  };
}

export function applyGlass(image: ImageData, design: GradientDesign) {
  const { width: w, height: h, data } = image;
  const g = design.glass;
  const rect = glassRect(design, w, h);
  const m = Math.min(w, h);
  const shadow = 0.03 * m;
  const pad = Math.ceil(rect.blur * 1.5 + shadow + 2);
  const bx0 = Math.max(0, Math.floor(rect.x0 - pad)), by0 = Math.max(0, Math.floor(rect.y0 - pad));
  const bx1 = Math.min(w, Math.ceil(rect.x1 + pad)), by1 = Math.min(h, Math.ceil(rect.y1 + pad));
  const bw = bx1 - bx0, bh = by1 - by0;
  if (bw <= 0 || bh <= 0) return;

  const buf = new Float32Array(bw * bh * 3);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const si = ((y + by0) * w + (x + bx0)) * 4, di = (y * bw + x) * 3;
      buf[di] = data[si];
      buf[di + 1] = data[si + 1];
      buf[di + 2] = data[si + 2];
    }
  }
  boxBlur(buf, bw, bh, Math.round(rect.blur / 2));

  const tint = hexToRgb(g.tint);
  const cx = (rect.x0 + rect.x1) / 2, cy = (rect.y0 + rect.y1) / 2;
  const hw = (rect.x1 - rect.x0) / 2, hh = (rect.y1 - rect.y0) / 2;
  const r = Math.min(rect.r, hw, hh);
  const edgeW = Math.max(1, m / 900);
  const edge = g.edge / 100;

  for (let y = by0; y < by1; y++) {
    const fy = clamp((y + 0.5 - rect.y0) / Math.max(1, rect.y1 - rect.y0));
    const ta = (g.tintTop + (g.tintBottom - g.tintTop) * fy) / 100;
    for (let x = bx0; x < bx1; x++) {
      const d = sdRoundRect(x + 0.5 - cx, y + 0.5 - cy, hw, hh, r);
      const i = (y * w + x) * 4;
      if (d > 0) {
        // Soft drop shadow outside the panel.
        if (d < shadow) {
          const s = 1 - d / shadow;
          const k = 1 - 0.16 * s * s;
          data[i] *= k;
          data[i + 1] *= k;
          data[i + 2] *= k;
        }
        continue;
      }
      const cover = clamp(0.5 - d); // antialiased edge
      const bi = ((y - by0) * bw + (x - bx0)) * 3;
      let rr = buf[bi] * (1 - ta) + tint[0] * ta;
      let gg = buf[bi + 1] * (1 - ta) + tint[1] * ta;
      let bb = buf[bi + 2] * (1 - ta) + tint[2] * ta;
      if (d > -edgeW * 1.5) {
        const e = edge * 0.55;
        rr += (255 - rr) * e;
        gg += (255 - gg) * e;
        bb += (255 - bb) * e;
      }
      data[i] = data[i] * (1 - cover) + rr * cover;
      data[i + 1] = data[i + 1] * (1 - cover) + gg * cover;
      data[i + 2] = data[i + 2] * (1 - cover) + bb * cover;
    }
  }
}

/** Frosted wash over the whole frame — the soft "app sidebar" gradient. */
export function applyFrost(image: ImageData, design: GradientDesign) {
  const f = design.frost;
  const { width: w, height: h, data } = image;
  const m = Math.min(w, h);
  const buf = new Float32Array(w * h * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    buf[j] = data[i];
    buf[j + 1] = data[i + 1];
    buf[j + 2] = data[i + 2];
  }
  boxBlur(buf, w, h, Math.round(((f.blur / 100) * m) / 2));
  const tint = hexToRgb(f.tint);
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) / h;
    const ta = (f.top + (f.bottom - f.top) * fy) / 100;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, j = (y * w + x) * 3;
      const n = hash(x, y) * 1.2; // re-dither after blurring
      data[i] = buf[j] * (1 - ta) + tint[0] * ta + n;
      data[i + 1] = buf[j + 1] * (1 - ta) + tint[1] * ta + n;
      data[i + 2] = buf[j + 2] * (1 - ta) + tint[2] * ta + n;
    }
  }
}
