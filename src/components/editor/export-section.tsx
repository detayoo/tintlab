"use client";

import * as React from "react";
import { toast } from "sonner";
import { DownloadSimpleIcon, MonitorIcon } from "@phosphor-icons/react";

import { PanelSection } from "@/toolcraft/ui";
import { cn } from "@/toolcraft/ui/lib/utils";
import { downloadBlob, exportPng, slug } from "@/lib/gradient/export";
import { wallpaperExports, type FrameNode } from "@/lib/gradient/types";

type Target = { id: string; label: string; detail: string; width: number; height: number };

export function useExporter() {
  const [busy, setBusy] = React.useState<string | null>(null);
  const run = React.useCallback(async (frame: FrameNode, target: Target) => {
    setBusy(target.id);
    const started = performance.now();
    try {
      const blob = await exportPng(frame.design, target.width, target.height);
      downloadBlob(blob, `${slug(frame.name)}-${target.width}x${target.height}.png`);
      const secs = ((performance.now() - started) / 1000).toFixed(1);
      toast.success(`${target.label} PNG ready`, { description: `${target.width} × ${target.height} · ${(blob.size / 1e6).toFixed(1)} MB · ${secs}s` });
    } catch (error) {
      toast.error("Export failed", { description: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(null);
    }
  }, []);
  return { busy, run };
}

export function ExportSection({ frame }: { frame: FrameNode }) {
  const { busy, run } = useExporter();
  const targets: Target[] = [
    { id: "1x", label: "Frame 1×", detail: `${frame.width} × ${frame.height}`, width: frame.width, height: frame.height },
    { id: "2x", label: "Frame 2×", detail: `${frame.width * 2} × ${frame.height * 2}`, width: frame.width * 2, height: frame.height * 2 },
    ...wallpaperExports,
  ];

  return (
    <PanelSection title="Export" description="Rendered pixel-by-pixel at full size with dithering, so it stays crisp and band-free on Retina screens.">
      <div className="flex flex-col gap-1" data-testid="export-targets">
        {targets.map((t) => {
          const isWallpaper = !t.id.endsWith("x");
          return (
            <button
              key={t.id}
              type="button"
              disabled={busy !== null}
              onClick={() => run(frame, t)}
              className={cn(
                "group flex h-9 items-center gap-2.5 rounded-md px-2 text-left transition-colors",
                "bg-[color:color-mix(in_oklab,var(--foreground)_4%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--foreground)_9%,transparent)]",
                "disabled:cursor-progress disabled:opacity-60",
              )}
            >
              <span className="grid size-5 place-items-center text-[color:var(--muted-foreground)] [&_svg]:size-4">
                {isWallpaper ? <MonitorIcon /> : <DownloadSimpleIcon />}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs-plus">{t.label}</span>
              <span className="font-mono text-2xs text-[color:var(--muted-foreground)] tabular-nums">
                {busy === t.id ? "Rendering…" : t.detail}
              </span>
            </button>
          );
        })}
      </div>
    </PanelSection>
  );
}
