"use client";

import * as React from "react";
import { toast } from "sonner";
import { MinusIcon, PlusIcon, QuestionIcon } from "@phosphor-icons/react";

import { Toaster, TooltipProvider } from "@/toolcraft/ui";
import { useEditor, nextFreeX } from "@/store/editor";
import { Canvas, fitViewport, MAX_ZOOM, MIN_ZOOM } from "./canvas";
import { Toolbar } from "./toolbar";
import { LayersPanel } from "./layers-panel";
import { Kbd, PropertiesPanel } from "./properties-panel";
import { createFrameFromImage } from "./image-inspector";
import { downloadBlob, exportPng, slug } from "@/lib/gradient/export";

const MAX_IMAGE_SIDE = 2400;

async function fileToImage(file: File): Promise<{ src: string; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * ratio), height = Math.round(bitmap.height * ratio);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { src: canvas.toDataURL("image/webp", 0.9), width, height };
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

const subscribeNoop = () => () => {};

/** The editor is a client-only tool (canvas, IndexedDB, screen-size aware panels). */
function useIsClient() {
  return React.useSyncExternalStore(subscribeNoop, () => true, () => false);
}

export function Editor() {
  const isClient = useIsClient();
  if (!isClient) return <main className="fixed inset-0" style={{ background: "var(--canvas)" }} />;
  return <EditorApp />;
}

function EditorApp() {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const hydrated = useEditor((s) => s.hydrated);
  const [showHelp, setShowHelp] = React.useState(false);

  React.useEffect(() => {
    useEditor.getState().hydrate();
  }, []);

  const importFiles = React.useCallback(async (files: File[], at?: { x: number; y: number }) => {
    const { addImage, doc, requestFit, select } = useEditor.getState();
    let offsetX = 0;
    for (const file of files) {
      const id = toast.loading("Reading the gradient…");
      try {
        const img = await fileToImage(file);
        // Place images at a comparable scale to the frames already on the canvas.
        const frameHeights = doc.nodes.filter((n) => n.kind === "frame").map((n) => n.height);
        const targetH = frameHeights.length ? Math.max(...frameHeights) : 1600;
        const k = targetH / img.height;
        const width = Math.round(img.width * k), height = Math.round(targetH);
        const imageId = addImage({
          name: file.name.replace(/\.[^.]+$/, "") || "Pasted image",
          src: img.src,
          width,
          height,
          x: at ? Math.round(at.x - width / 2) + offsetX : nextFreeX(useEditor.getState().doc.nodes),
          y: at ? Math.round(at.y - height / 2) : 0,
        });
        offsetX += width * 2 + 160;
        const image = useEditor.getState().doc.nodes.find((n) => n.id === imageId);
        if (image?.kind !== "image") continue;
        const { id: frameId, result } = await createFrameFromImage(image);
        select(frameId);
        toast.success("Gradient extracted", { id, description: `${result.model} · ${Math.round(result.confidence * 100)}% match` });
      } catch (error) {
        toast.error("Couldn't read that image", { id, description: error instanceof Error ? error.message : undefined });
      }
    }
    requestFit();
  }, []);

  // Paste images from the clipboard.
  React.useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        e.preventDefault();
        importFiles(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [importFiles]);

  // Keyboard shortcuts.
  React.useEffect(() => {
    const zoomBy = (factor: number) => {
      const { viewport, setViewport } = useEditor.getState();
      const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, viewport.zoom * factor));
      const k = zoom / viewport.zoom;
      setViewport({ zoom, x: cx - (cx - viewport.x) * k, y: cy - (cy - viewport.y) * k });
    };
    const onKey = async (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const s = useEditor.getState();
      const mod = e.metaKey || e.ctrlKey;
      const sel = s.doc.nodes.find((n) => n.id === s.selectedId);
      const key = e.key.toLowerCase();

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        s.redo();
        return;
      }
      if (mod && key === "d" && sel) {
        e.preventDefault();
        s.duplicate(sel.id);
        return;
      }
      if (mod && e.shiftKey && key === "k") {
        e.preventDefault();
        fileInputRef.current?.click();
        return;
      }
      if (mod && key === "e" && sel?.kind === "frame") {
        e.preventDefault();
        const blob = await exportPng(sel.design, sel.width, sel.height);
        downloadBlob(blob, `${slug(sel.name)}-${sel.width}x${sel.height}.png`);
        return;
      }
      if (mod && (key === "=" || key === "+")) {
        e.preventDefault();
        zoomBy(1.25);
        return;
      }
      if (mod && key === "-") {
        e.preventDefault();
        zoomBy(0.8);
        return;
      }
      if (mod) return;

      if (e.shiftKey && (e.code === "Digit1" || key === "!" || key === "1")) {
        s.requestFit();
        return;
      }
      if (e.shiftKey && (e.code === "Digit0" || key === ")" || key === "0")) {
        const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
        const k = 1 / s.viewport.zoom;
        s.setViewport({ zoom: 1, x: cx - (cx - s.viewport.x) * k, y: cy - (cy - s.viewport.y) * k });
        return;
      }
      if (e.shiftKey && (e.code === "Digit2" || key === "@" || key === "2") && sel) {
        const vp = fitViewport([sel], window.innerWidth, window.innerHeight);
        if (vp) s.setViewport(vp);
        return;
      }
      if (key === "v") s.setTool("move");
      else if (key === "h") s.setTool("hand");
      else if (key === "f" || key === "a") s.setTool("frame");
      else if (key === "r" && sel?.kind === "frame") {
        if (e.shiftKey) s.variations(sel.id);
        else s.randomize(sel.id);
      } else if ((key === "backspace" || key === "delete") && sel) {
        e.preventDefault();
        s.removeNode(sel.id);
      } else if (key === "escape") {
        s.select(null);
        s.setTool("move");
      } else if (key === "?") setShowHelp((v) => !v);
      else if (sel && key.startsWith("arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
        s.updateNode(sel.id, { x: sel.x + dx, y: sel.y + dy }, { coalesce: `nudge:${sel.id}` });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <TooltipProvider delay={350}>
      <main className="fixed inset-0 overflow-hidden" data-hydrated={hydrated}>
        <Canvas onDropFiles={importFiles} />
        <div className="pointer-events-none absolute inset-0">
          <LayersPanel />
          <PropertiesPanel />
          <Toolbar onImportImage={() => fileInputRef.current?.click()} />
          <ZoomControls onHelp={() => setShowHelp((v) => !v)} />
          {showHelp ? <ShortcutSheet onClose={() => setShowHelp(false)} /> : null}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) importFiles(files);
          }}
        />
        <Toaster position="top-center" theme="dark" />
      </main>
    </TooltipProvider>
  );
}

function ZoomControls({ onHelp }: { onHelp: () => void }) {
  const zoom = useEditor((s) => s.viewport.zoom);
  const { setViewport, requestFit } = useEditor.getState();
  const zoomBy = (factor: number) =>
    setViewport((vp) => {
      const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, vp.zoom * factor));
      const k = z / vp.zoom;
      return { zoom: z, x: cx - (cx - vp.x) * k, y: cy - (cy - vp.y) * k };
    });
  const btn =
    "grid size-7 place-items-center rounded-md text-[color:var(--muted-foreground)] hover:bg-white/8 hover:text-[color:var(--foreground)] [&_svg]:size-3.5";
  return (
    <div className="toolcraft-panel-surface floating-popup-surface pointer-events-auto absolute right-[336px] bottom-4 hidden items-center gap-0.5 rounded-lg border p-0.5 xl:flex">
      <button type="button" aria-label="Zoom out" className={btn} onClick={() => zoomBy(0.8)}>
        <MinusIcon />
      </button>
      <button
        type="button"
        title="Zoom to fit (⇧1)"
        onClick={requestFit}
        className="h-7 min-w-12 rounded-md px-1.5 font-mono text-2xs tabular-nums hover:bg-white/8"
      >
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" className={btn} onClick={() => zoomBy(1.25)}>
        <PlusIcon />
      </button>
      <div className="mx-0.5 h-4 w-px bg-white/10" />
      <button type="button" aria-label="Keyboard shortcuts" className={btn} onClick={onHelp}>
        <QuestionIcon />
      </button>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ["Move", "V"],
  ["Hand / pan", "H or hold Space"],
  ["Draw frame", "F"],
  ["Randomize colors", "R"],
  ["4 variations", "⇧ R"],
  ["Paste image → gradient", "⌘ V"],
  ["Place image", "⇧ ⌘ K"],
  ["Export frame PNG", "⌘ E"],
  ["Duplicate", "⌘ D"],
  ["Delete", "⌫"],
  ["Undo / redo", "⌘ Z / ⇧ ⌘ Z"],
  ["Zoom to fit", "⇧ 1"],
  ["Zoom to selection", "⇧ 2"],
  ["Zoom 100%", "⇧ 0"],
  ["Zoom in / out", "⌘ + / ⌘ −, pinch"],
  ["Nudge", "Arrows (⇧ ×10)"],
];

function ShortcutSheet({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="toolcraft-panel-surface floating-popup-surface pointer-events-auto absolute right-[336px] bottom-16 w-72 rounded-lg border p-3"
      role="dialog"
      aria-label="Keyboard shortcuts"
    >
      <div className="mb-2 flex items-center justify-between">
        <p className="m-0 text-xs-plus font-medium">Keyboard shortcuts</p>
        <button type="button" onClick={onClose} className="text-2xs text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]">
          Close
        </button>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {SHORTCUTS.map(([label, keys]) => (
          <li key={label} className="flex items-center justify-between text-2xs text-[color:var(--muted-foreground)]">
            <span>{label}</span>
            <Kbd>{keys}</Kbd>
          </li>
        ))}
      </ul>
    </div>
  );
}
