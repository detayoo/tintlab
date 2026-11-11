"use client";

import * as React from "react";
import { CaretDownIcon, DownloadSimpleIcon, MinusIcon, MoonIcon, PlusIcon, QuestionIcon, SunIcon } from "@phosphor-icons/react";

import { cn } from "@/toolcraft/ui/lib/utils";
import { useEditor } from "@/store/editor";
import { wallpaperExports, type FrameNode } from "@/lib/gradient/types";
import { CanvasContextMenu, type MenuItem } from "./context-menu";
import { copyFrameAs, exportFrameAs } from "./export-actions";
import { MAX_ZOOM, MIN_ZOOM } from "./canvas";
import { useTheme } from "./use-theme";
import { Hint } from "./hint";

/** The frame export targets, used by the header menu and the properties panel. */
export function exportMenuItems(frame: FrameNode): MenuItem[] {
  const dims = (w: number, h: number) => `${w} × ${h}`;
  return [
    { kind: "item", label: "PNG · frame size", shortcut: dims(frame.width, frame.height), onSelect: () => exportFrameAs(frame, frame.width, frame.height) },
    { kind: "item", label: "PNG · 2×", shortcut: dims(frame.width * 2, frame.height * 2), onSelect: () => exportFrameAs(frame, frame.width * 2, frame.height * 2, "PNG 2×") },
    { kind: "separator" },
    ...wallpaperExports.map((t) => ({
      kind: "item" as const,
      label: t.label,
      shortcut: t.detail,
      onSelect: () => exportFrameAs(frame, t.width, t.height, t.label),
    })),
    { kind: "separator" },
    { kind: "item", label: "Copy as CSS", onSelect: () => copyFrameAs(frame, "css") },
    { kind: "item", label: "Copy as JSON", onSelect: () => copyFrameAs(frame, "json") },
    { kind: "item", label: "Copy color codes", onSelect: () => copyFrameAs(frame, "hex") },
  ];
}

function zoomAroundCenter(factor: number) {
  useEditor.getState().setViewport((vp) => {
    const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, vp.zoom * factor));
    const k = z / vp.zoom;
    return { zoom: z, x: cx - (cx - vp.x) * k, y: cy - (cy - vp.y) * k };
  });
}

/** Slim top-right bar: zoom, shortcuts and the primary Export action (like Figma's Share). */
export function MiniHeader({ onHelp }: { onHelp: () => void }) {
  const zoom = useEditor((s) => s.viewport.zoom);
  const frame = useEditor((s) => {
    const node = s.doc.nodes.find((n) => n.id === s.selectedId);
    return node?.kind === "frame" ? node : null;
  });
  const requestFit = useEditor((s) => s.requestFit);
  const [menu, setMenu] = React.useState<{ x: number; y: number } | null>(null);
  const exportRef = React.useRef<HTMLButtonElement>(null);
  const [theme, setTheme] = useTheme();

  const iconBtn =
    "grid size-7 place-items-center rounded-md text-[color:var(--muted-foreground)] hover:bg-[color:var(--tint-8)] hover:text-[color:var(--foreground)] [&_svg]:size-3.5";

  return (
    <div
      className="toolcraft-panel-surface floating-popup-surface pointer-events-auto absolute top-3 right-3 flex h-11 w-[312px] max-w-[calc(100vw-24px)] items-center justify-between gap-1 rounded-lg border px-1.5"
      data-testid="mini-header"
    >
      <div className="flex items-center gap-0.5">
        <Hint label="Zoom out" keys={["⌘", "−"]} side="bottom">
          <button type="button" aria-label="Zoom out" className={iconBtn} onClick={() => zoomAroundCenter(0.8)}>
            <MinusIcon />
          </button>
        </Hint>
        <Hint label="Zoom to fit" description="Pinch or ⌘-scroll to zoom freely." keys={["⇧", "1"]} side="bottom">
          <button
            type="button"
            aria-label="Zoom to fit"
            onClick={requestFit}
            className="h-7 min-w-11 rounded-md px-1 font-mono text-2xs tabular-nums hover:bg-[color:var(--tint-8)]"
          >
            {Math.round(zoom * 100)}%
          </button>
        </Hint>
        <Hint label="Zoom in" keys={["⌘", "+"]} side="bottom">
          <button type="button" aria-label="Zoom in" className={iconBtn} onClick={() => zoomAroundCenter(1.25)}>
            <PlusIcon />
          </button>
        </Hint>
        <div className="mx-1 h-4 w-px bg-[color:var(--tint-10)]" />
        <Hint label="Keyboard shortcuts" keys={["?"]} side="bottom">
          <button type="button" aria-label="Keyboard shortcuts" className={iconBtn} onClick={onHelp}>
            <QuestionIcon />
          </button>
        </Hint>
        <Hint label={theme === "dark" ? "Light mode" : "Dark mode"} keys={["⇧", "D"]} side="bottom">
          <button
            type="button"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className={iconBtn}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            data-testid="theme-toggle"
          >
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
        </Hint>
      </div>

      <Hint
        label="Export"
        description={frame ? "PNG at frame size, 2×, or wallpaper sizes up to 6K. ⇧⌘E exports 4K." : "Select a frame to export it."}
        keys={["⌘", "E"]}
        side="bottom"
      >
      <button
        ref={exportRef}
        type="button"
        aria-disabled={!frame || undefined}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onClick={() => {
          if (!frame) return;
          const rect = exportRef.current?.getBoundingClientRect();
          if (rect) setMenu(menu ? null : { x: rect.right - 260, y: rect.bottom + 6 });
        }}
        className={cn(
          "flex h-7 items-center gap-1 rounded-md bg-[color:var(--accent)] pr-1.5 pl-2 text-[12px] leading-none font-medium text-white",
          "transition-[filter,transform] duration-100 hover:brightness-110 active:scale-[0.97] aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:brightness-100 aria-disabled:active:scale-100",
          "[&_svg]:size-3.5",
        )}
      >
        <DownloadSimpleIcon weight="bold" />
        Export
        <CaretDownIcon className="opacity-80" />
      </button>
      </Hint>

      {menu && frame ? <CanvasContextMenu x={menu.x} y={menu.y} items={exportMenuItems(frame)} onClose={() => setMenu(null)} /> : null}
    </div>
  );
}
