import { formatPosition, resolveStops, type ResolvedStop } from "./render";
import type { GradientDesign } from "./types";
import { shiftHue } from "./color";

const colorOf = (s: ResolvedStop) =>
  s.alpha >= 1 ? s.color : `color-mix(in srgb, ${s.color} ${Math.round(s.alpha * 100)}%, transparent)`;

const list = (stops: ResolvedStop[], map: (t: number) => number = (t) => t) =>
  stops.map((s) => `${colorOf(s)} ${formatPosition(map(s.t))}`).join(", ");

/** CSS `background` value approximating the design (grain is not representable in CSS). */
export function designToCss(design: GradientDesign): string {
  const base = baseCss(design);
  if (!design.frost?.show) return base;
  const f = design.frost;
  const hex = f.tint.replace("#", "");
  const rgb = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(" ");
  return `linear-gradient(180deg, rgb(${rgb} / ${f.top}%), rgb(${rgb} / ${f.bottom}%)), ${base}`;
}

function baseCss(design: GradientDesign): string {
  const space = design.colorSpace === "oklab" ? "in oklab " : "";
  const at = `at ${design.centerX}% ${design.centerY}%`;

  if (design.mode === "horizon") {
    const hy = design.horizon / 100;
    const soft = (design.softness / 100) * 0.5;
    const skyEnd = Math.max(0, hy - soft / 2);
    const groundStart = Math.min(1, hy + soft / 2);
    const sky = resolveStops(design.sky, design);
    const ground = resolveStops(design.ground, design);
    return `linear-gradient(${space}180deg, ${list(sky, (t) => t * skyEnd)}, ${list(ground, (t) => groundStart + t * (1 - groundStart))})`;
  }

  if (design.mode === "mesh") {
    const blend = design.blend / 100;
    const blobs = design.mesh.map((p) => {
      const color = shiftHue(p.color, design.hueOffset, design.saturation / 100);
      return `radial-gradient(circle at ${p.x}% ${p.y}%, ${color} 0%, transparent ${Math.round(p.radius * blend * 1.6)}%)`;
    });
    return [...blobs, shiftHue(design.meshBase, design.hueOffset, design.saturation / 100)].join(", ");
  }

  const stops = resolveStops(design.stops, design);
  const scale = design.scale / 100;
  const repeating = design.mode === "repeating" && design.repeats > 1;
  let body: string;
  if (repeating) {
    const period = 1 / design.repeats;
    const forward = stops.map((s) => `${colorOf(s)} ${formatPosition(s.t * period * scale)}`);
    const backward = design.mirror
      ? [...stops].reverse().map((s) => `${colorOf(s)} ${formatPosition((2 - s.t) * period * scale)}`)
      : [];
    body = [...forward, ...backward].join(", ");
  } else {
    body = list(stops, (t) => t * scale);
  }
  const prefix = repeating ? "repeating-" : "";

  switch (design.gradientType) {
    case "linear":
      return `${prefix}linear-gradient(${space}${design.angle}deg, ${body})`;
    case "radial":
      return `${prefix}radial-gradient(${space}circle farthest-corner ${at}, ${body})`;
    case "angular":
      return `${prefix}conic-gradient(${space}from ${design.angle}deg ${at}, ${body})`;
    case "diamond":
      // CSS has no diamond gradient; a closest-side ellipse is the nearest match.
      return `${prefix}radial-gradient(${space}closest-side ${at}, ${body})`;
  }
}

export function designToCssSnippet(design: GradientDesign, name = "gradient"): string {
  const className = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "gradient";
  const notes = [
    design.grain > 0 ? "/* Grain is baked into PNG exports only. */" : null,
    design.gradientType === "diamond" && design.mode !== "horizon" ? "/* Diamond is approximated in CSS. */" : null,
  ].filter(Boolean);
  const lines = [...notes, `.${className} {`, `  background: ${designToCss(design)};`, `}`];
  if (design.glass?.show) {
    const g = design.glass;
    const hex = g.tint.replace("#", "");
    const rgb = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(" ");
    lines.push(
      "",
      `.${className}-glass {`,
      `  background: linear-gradient(180deg, rgb(${rgb} / ${g.tintTop}%), rgb(${rgb} / ${g.tintBottom}%));`,
      `  backdrop-filter: blur(${Math.round(g.blur * 10.8)}px) saturate(1.1);`,
      `  -webkit-backdrop-filter: blur(${Math.round(g.blur * 10.8)}px) saturate(1.1);`,
      `  border-radius: ${Math.round(g.radius * 10.8)}px;`,
      `  box-shadow: inset 0 0 0 1px rgb(255 255 255 / ${Math.round(g.edge * 0.6)}%), 0 12px 40px rgb(0 0 0 / 16%);`,
      `}`,
      `/* blur / radius assume a ~1080px-tall surface; scale to taste. */`,
    );
  }
  return lines.join("\n");
}

export function designToTokens(design: GradientDesign) {
  const res = (stops: GradientDesign["stops"]) =>
    resolveStops(stops, design).map((s) => ({ color: s.color, position: formatPosition(s.t), opacity: Math.round(s.alpha * 100) }));
  const glass = { ...(design.glass?.show ? { glass: design.glass } : {}), ...(design.frost?.show ? { frost: design.frost } : {}) };
  if (design.mode === "mesh") return { mode: design.mode, base: design.meshBase, points: design.mesh, warp: design.warp, ...glass };
  return design.mode === "horizon"
    ? { mode: design.mode, horizon: design.horizon, sky: res(design.sky), ground: res(design.ground), ...glass }
    : { mode: design.mode, type: design.gradientType, angle: design.angle, stops: res(design.stops), ...glass };
}
