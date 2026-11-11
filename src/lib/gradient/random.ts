import { hslToRgb, oklabToRgb, rgbToHex, shiftHue } from "./color";
import type { GradientDesign, GradientStop } from "./types";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** Fully independent colors across the full RGB range. */
function wildColor(): string {
  return rgbToHex([rand(0, 255), rand(0, 255), rand(0, 255)]);
}

/** Harmonious palette built from a base hue walk in OKLCh. */
function harmoniousColors(count: number): string[] {
  const baseHue = rand(0, Math.PI * 2);
  const hueStep = rand(0.25, 0.9) * (Math.random() > 0.5 ? 1 : -1);
  const startL = rand(0.35, 0.85);
  const endL = rand(0.35, 0.85);
  return Array.from({ length: count }, (_, i) => {
    const f = count === 1 ? 0 : i / (count - 1);
    const hue = baseHue + hueStep * i;
    const chroma = rand(0.06, 0.2);
    const L = startL + (endL - startL) * f + rand(-0.06, 0.06);
    return rgbToHex(oklabToRgb([L, Math.cos(hue) * chroma, Math.sin(hue) * chroma]));
  });
}

function randomizeStops(stops: readonly GradientStop[], everyStop: boolean): GradientStop[] {
  const colors = everyStop ? stops.map(wildColor) : harmoniousColors(stops.length);
  return stops.map((stop, i) => ({ ...stop, color: colors[i] }));
}

export function randomizeDesign(design: GradientDesign): GradientDesign {
  const every = design.randomizeEveryStop;
  if (design.mode === "horizon") {
    return {
      ...design,
      hueOffset: 0,
      sky: randomizeStops(design.sky, every),
      ground: randomizeStops(design.ground, every),
    };
  }
  if (design.mode === "mesh") {
    const colors = every ? design.mesh.map(wildColor) : harmoniousColors(design.mesh.length + 1);
    return {
      ...design,
      hueOffset: 0,
      meshBase: every ? wildColor() : colors[colors.length - 1],
      mesh: design.mesh.map((p, i) => ({
        ...p,
        color: colors[i],
        x: Math.round(rand(0, 100)),
        y: Math.round(rand(0, 100)),
        radius: Math.round(rand(18, 45)),
      })),
    };
  }
  return { ...design, hueOffset: 0, stops: randomizeStops(design.stops, every) };
}

/** A gentle variation: hue nudge + slight per-stop drift, keeps structure. */
export function varyDesign(design: GradientDesign, amount = 1): GradientDesign {
  const drift = (stops: readonly GradientStop[]) =>
    stops.map((s) => ({ ...s, color: shiftHue(s.color, rand(-18, 18) * amount, rand(0.9, 1.15)) }));
  return {
    ...design,
    hueOffset: Math.round(((design.hueOffset + rand(-70, 70) * amount + 540) % 360) - 180),
    stops: drift(design.stops),
    sky: drift(design.sky),
    ground: drift(design.ground),
    mesh: design.mesh.map((p) => ({
      ...p,
      color: shiftHue(p.color, rand(-18, 18) * amount),
      x: Math.min(100, Math.max(0, p.x + rand(-12, 12) * amount)),
      y: Math.min(100, Math.max(0, p.y + rand(-12, 12) * amount)),
    })),
    horizon: design.mode === "horizon" ? Math.min(85, Math.max(15, design.horizon + rand(-8, 8) * amount)) : design.horizon,
  };
}

export function randomHslColor(): string {
  return rgbToHex(hslToRgb([rand(0, 360), rand(0.4, 0.9), rand(0.35, 0.7)]));
}
