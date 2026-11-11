"use client";

import { toast } from "sonner";
import { track } from "@vercel/analytics";

import { downloadBlob, exportPng, slug } from "@/lib/gradient/export";
import { designToCssSnippet, designToTokens } from "@/lib/gradient/css";
import type { FrameNode } from "@/lib/gradient/types";
import { designSwatches } from "@/lib/gradient/render";

/** Renders a frame at any size and downloads it, with progress + result toasts. */
export async function exportFrameAs(frame: FrameNode, width: number, height: number, label = "PNG") {
  const id = toast.loading(`Rendering ${label} · ${width} × ${height}…`);
  const started = performance.now();
  try {
    const blob = await exportPng(frame.design, width, height);
    downloadBlob(blob, `${slug(frame.name)}-${width}x${height}.png`);
    track("export_png", { target: label, width, height, mode: frame.design.mode });
    const secs = ((performance.now() - started) / 1000).toFixed(1);
    toast.success(`${label} downloaded`, { id, description: `${width} × ${height} · ${(blob.size / 1e6).toFixed(1)} MB · ${secs}s` });
  } catch (error) {
    toast.error("Export failed", { id, description: error instanceof Error ? error.message : String(error) });
  }
}

export async function copyFrameAs(frame: FrameNode, format: "css" | "json" | "hex") {
  const text =
    format === "css"
      ? designToCssSnippet(frame.design, frame.name)
      : format === "hex"
        ? designSwatches(frame.design).map((g) => `${g.label}: ${g.colors.join(", ")}`).join("\n")
        : JSON.stringify(designToTokens(frame.design), null, 2);
  try {
    await navigator.clipboard.writeText(text);
    track("copy", { format });
    toast.success(format === "css" ? "CSS copied" : format === "hex" ? "Color codes copied" : "Gradient JSON copied");
  } catch {
    toast.error("Clipboard is blocked in this browser.");
  }
}
