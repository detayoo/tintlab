"use client";

import { drawLabels, labelGeometry, renderDesign } from "./render";
import type { GradientDesign } from "./types";

let worker: Worker | null = null;
let requestId = 0;
const pending = new Map<number, { resolve: (img: ImageData) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  if (!worker) {
    try {
      worker = new Worker(new URL("./export.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<{ id: number; image?: ImageData; error?: string }>) => {
        const job = pending.get(event.data.id);
        if (!job) return;
        pending.delete(event.data.id);
        if (event.data.image) job.resolve(event.data.image);
        else job.reject(new Error(event.data.error ?? "Render failed"));
      };
    } catch {
      worker = null;
    }
  }
  return worker;
}

/** Renders off the main thread when possible so 4K–6K exports don't freeze the editor. */
function renderPixels(design: GradientDesign, width: number, height: number): Promise<ImageData> {
  const w = getWorker();
  if (!w) return Promise.resolve(renderDesign(design, width, height));
  const id = ++requestId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, design, width, height });
  });
}

export async function exportPng(design: GradientDesign, width: number, height: number): Promise<Blob> {
  const w = Math.round(width), h = Math.round(height);
  const image = await renderPixels(design, w, h);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.putImageData(image, 0, 0);
  // Labels use the app's typeface (Intern), resolved from the page so exports match the canvas.
  const fontFamily = getComputedStyle(document.body).fontFamily;
  if (design.labels.show) {
    const { fontSize } = labelGeometry(design, w, h);
    await document.fonts?.load(`${design.labels.weight} ${fontSize}px ${fontFamily}`).catch(() => undefined);
  }
  drawLabels(ctx, design, w, h, fontFamily);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't encode the PNG."))), "image/png"),
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const slug = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "gradient";
