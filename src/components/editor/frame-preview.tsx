"use client";

import * as React from "react";

import { labelGeometry, labelText } from "@/lib/gradient/render";
import { releasePreview, requestPreview } from "@/lib/gradient/preview";
import type { GradientDesign } from "@/lib/gradient/types";

const TIERS = [192, 384, 768, 1280, 1800];

/** Picks a render resolution tier from the on-screen size so zooming doesn't re-render every frame. */
function pickTier(onScreenLongSide: number, maxLongSide: number) {
  const target = Math.min(onScreenLongSide, maxLongSide);
  return TIERS.find((t) => t >= target) ?? TIERS[TIERS.length - 1];
}

export function FramePreview({
  id,
  design,
  width,
  height,
  zoom,
}: {
  id: string;
  design: GradientDesign;
  width: number;
  height: number;
  zoom: number;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const seqRef = React.useRef(0);
  const drawnRef = React.useRef(0);
  const dpr = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const longSide = Math.max(width, height);
  // Mesh / frost output has no hard edges, so a lower preview resolution looks identical.
  const smooth = (design.mode === "mesh" || design.frost?.show) && design.grain === 0;
  const tier = Math.min(pickTier(longSide * zoom * dpr, longSide), smooth ? 768 : Infinity);
  const ratio = tier / longSide;
  const rw = Math.max(1, Math.round(width * ratio));
  const rh = Math.max(1, Math.round(height * ratio));

  React.useEffect(() => {
    const seq = ++seqRef.current;
    requestPreview(id, seq, design, rw, rh, Math.min(1, 0.6 + ratio), (image, doneSeq) => {
      const canvas = canvasRef.current;
      // Show every result newer than what's on screen, so drags stay live.
      if (!canvas || doneSeq <= drawnRef.current) return;
      drawnRef.current = doneSeq;
      if (canvas.width !== image.width || canvas.height !== image.height) {
        canvas.width = image.width;
        canvas.height = image.height;
      }
      canvas.getContext("2d")?.putImageData(image, 0, 0);
    });
  }, [id, design, rw, rh, ratio]);

  React.useEffect(() => () => releasePreview(id), [id]);

  const { fontSize, top, inset } = labelGeometry(design, width, height);
  const labels = design.labels;
  const [leftLabel, rightLabel] = labelText(design);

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
          <span>{leftLabel}</span>
          {rightLabel ? <span>{rightLabel}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
