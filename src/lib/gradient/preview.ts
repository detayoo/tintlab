"use client";

import { renderDesign } from "./render";
import type { GradientDesign } from "./types";

type Listener = (image: ImageData, seq: number) => void;

let worker: Worker | null | undefined;
const listeners = new Map<string, Listener>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./preview.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<{ key: string; seq: number; image: ImageData }>) => {
      listeners.get(event.data.key)?.(event.data.image, event.data.seq);
    };
  } catch {
    worker = null;
  }
  return worker;
}

/** Renders a preview off the main thread (falls back to inline rendering). */
export function requestPreview(
  key: string,
  seq: number,
  design: GradientDesign,
  width: number,
  height: number,
  grainScale: number,
  onImage: Listener,
) {
  listeners.set(key, onImage);
  const w = getWorker();
  if (!w) {
    onImage(renderDesign(design, width, height, { grainScale }), seq);
    return;
  }
  w.postMessage({ key, seq, design, width, height, grainScale });
}

export function releasePreview(key: string) {
  listeners.delete(key);
}
