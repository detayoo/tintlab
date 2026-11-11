"use client";

import * as React from "react";

import { labelGeometry, renderDesign } from "@/lib/gradient/render";
import type { GradientDesign } from "@/lib/gradient/types";

const TIERS = [192, 384, 768, 1280, 1800];

/** Picks a render resolution tier from the on-screen size so zooming doesn't re-render every frame. */
function pickTier(onScreenLongSide: number, maxLongSide: number) {
  const target = Math.min(onScreenLongSide, maxLongSide);
  return TIERS.find((t) => t >= target) ?? TIERS[TIERS.length - 1];
}

export function FramePreview({
  design,
  width,
  height,
  zoom,
}: {
  design: GradientDesign;
  width: number;
  height: number;
  zoom: number;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const dpr = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const longSide = Math.max(width, height);
  const tier = pickTier(longSide * zoom * dpr, longSide);
  const ratio = tier / longSide;
  const rw = Math.max(1, Math.round(width * ratio));
  const rh = Math.max(1, Math.round(height * ratio));

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const frame = requestAnimationFrame(() => {
      canvas.width = rw;
      canvas.height = rh;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      // Scale grain with resolution so the preview reads like the export.
      ctx.putImageData(renderDesign(design, rw, rh, { grainScale: Math.min(1, 0.6 + ratio) }), 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [design, rw, rh, ratio]);

  const { fontSize, top, inset } = labelGeometry(design, width, height);
  const labels = design.labels;

  return (
    <div className="checkerboard absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      {labels.show ? (
        <div
          className="pointer-events-none absolute right-0 left-0 flex justify-between whitespace-nowrap"
          style={{
            top,
            paddingLeft: inset,
            paddingRight: inset,
            fontSize,
            lineHeight: 1,
            color: labels.color,
            fontWeight: labels.weight,
          }}
        >
          <span>{labels.city}</span>
          <span>{labels.time}</span>
        </div>
      ) : null}
    </div>
  );
}
