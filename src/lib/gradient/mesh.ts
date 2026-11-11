// Mesh (soft blob) gradients and the frosted-glass panel pass.

import { clamp, hexToRgb, oklabToRgb, rgbToOklab, shiftHue, type RGB } from "./color";
import { hash, type RenderOptions } from "./render";
import type { GradientDesign } from "./types";

/** Coarse evaluation grid size: ¼ of the output, kept between 96 and 900 px on the long side. */
const gridLongSide = (w: number, h: number) => Math.min(900, Math.max(96, Math.ceil(Math.max(w, h) / 4)));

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

  // The field is very smooth, so evaluate it on a coarse grid and bilinearly upsample.
  // Visually identical, ~10× faster, and it keeps 6K exports quick.
  const scale = Math.min(1, gridLongSide(w, h) / Math.max(w, h));
  const gw = Math.max(2, Math.round(w * scale)), gh = Math.max(2, Math.round(h * scale));
  const field = new Float32Array(gw * gh * 3);
  for (let gy = 0; gy < gh; gy++) {
    const v = gy / (gh - 1);
    for (let gx = 0; gx < gw; gx++) {
      const u = gx / (gw - 1);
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
      const rgb: RGB = useLab ? oklabToRgb([c0 / sw, c1 / sw, c2 / sw]) : [c0 / sw, c1 / sw, c2 / sw];
      const k = (gy * gw + gx) * 3;
      field[k] = rgb[0];
      field[k + 1] = rgb[1];
      field[k + 2] = rgb[2];
    }
  }

  const sx = (gw - 1) / Math.max(1, w - 1), sy = (gh - 1) / Math.max(1, h - 1);
  for (let y = 0; y < h; y++) {
    const fy = y * sy, y0 = Math.min(gh - 2, Math.floor(fy)), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = x * sx, x0 = Math.min(gw - 2, Math.floor(fx)), tx = fx - x0;
      const a = (y0 * gw + x0) * 3, b = a + 3, c = a + gw * 3, d = c + 3;
      const noise = hash(x, y);
      const n = noise * grain + noise * 1.2;
      const i = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = field[a + ch] + (field[b + ch] - field[a + ch]) * tx;
        const bot = field[c + ch] + (field[d + ch] - field[c + ch]) * tx;
        data[i + ch] = top + (bot - top) * ty + n;
      }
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

/**
 * Large blurs are smooth, so run them on a downsampled copy and upsample bilinearly.
 * Small radii fall back to the exact full-resolution blur.
 */
function smoothBlur(buf: Float32Array, w: number, h: number, radius: number): Float32Array {
  const factor = Math.max(1, Math.floor(radius / 3));
  if (factor <= 1) {
    boxBlur(buf, w, h, Math.round(radius));
    return buf;
  }
  const sw = Math.max(2, Math.ceil(w / factor)), sh = Math.max(2, Math.ceil(h / factor));
  const small = new Float32Array(sw * sh * 3);
  const counts = new Float32Array(sw * sh);
  for (let y = 0; y < h; y++) {
    const yy = Math.min(sh - 1, Math.floor(y / factor));
    for (let x = 0; x < w; x++) {
      const xx = Math.min(sw - 1, Math.floor(x / factor));
      const s = (yy * sw + xx), j = (y * w + x) * 3;
      small[s * 3] += buf[j];
      small[s * 3 + 1] += buf[j + 1];
      small[s * 3 + 2] += buf[j + 2];
      counts[s]++;
    }
  }
  for (let s = 0; s < counts.length; s++) {
    const c = counts[s] || 1;
    small[s * 3] /= c;
    small[s * 3 + 1] /= c;
    small[s * 3 + 2] /= c;
  }
  boxBlur(small, sw, sh, Math.max(1, Math.round(radius / factor)));
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) / factor - 0.5));
    const y0 = Math.min(sh - 2, Math.floor(fy)), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) / factor - 0.5));
      const x0 = Math.min(sw - 2, Math.floor(fx)), tx = fx - x0;
      const a = (y0 * sw + x0) * 3, b = a + 3, c = a + sw * 3, d = c + 3;
      const j = (y * w + x) * 3;
      for (let ch = 0; ch < 3; ch++) {
        const top = small[a + ch] + (small[b + ch] - small[a + ch]) * tx;
        const bot = small[c + ch] + (small[d + ch] - small[c + ch]) * tx;
        out[j + ch] = top + (bot - top) * ty;
      }
    }
  }
  return out;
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
  const blurred = smoothBlur(buf, bw, bh, rect.blur / 2);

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
      let rr = blurred[bi] * (1 - ta) + tint[0] * ta;
      let gg = blurred[bi + 1] * (1 - ta) + tint[1] * ta;
      let bb = blurred[bi + 2] * (1 - ta) + tint[2] * ta;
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
  const blurred = smoothBlur(buf, w, h, ((f.blur / 100) * m) / 2);
  const tint = hexToRgb(f.tint);
  for (let y = 0; y < h; y++) {
    const fy = (y + 0.5) / h;
    const ta = (f.top + (f.bottom - f.top) * fy) / 100;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, j = (y * w + x) * 3;
      const n = hash(x, y) * 1.2; // re-dither after blurring
      data[i] = blurred[j] * (1 - ta) + tint[0] * ta + n;
      data[i + 1] = blurred[j + 1] * (1 - ta) + tint[1] * ta + n;
      data[i + 2] = blurred[j + 2] * (1 - ta) + tint[2] * ta + n;
    }
  }
}
