"use client";

import * as React from "react";

import { CanvasDotPattern } from "@/toolcraft/ui";
import { toast } from "sonner";
import { uid, useEditor, type Viewport } from "@/store/editor";
import { downloadBlob, exportPng, slug } from "@/lib/gradient/export";
import { designToCssSnippet } from "@/lib/gradient/css";
import { designSwatches } from "@/lib/gradient/render";
import { CanvasContextMenu, type MenuItem } from "./context-menu";
import { Hint } from "./hint";
import type { CanvasNode, FrameNode } from "@/lib/gradient/types";
import { FramePreview } from "./frame-preview";

type Drag =
  | { kind: "pan"; startX: number; startY: number; vp: Viewport }
  | { kind: "move"; id: string; startX: number; startY: number; nodeX: number; nodeY: number; moved: boolean }
  | {
      kind: "resize";
      id: string;
      corner: "nw" | "ne" | "sw" | "se";
      startX: number;
      startY: number;
      node: { x: number; y: number; width: number; height: number };
    }
  | { kind: "draw"; startX: number; startY: number; curX: number; curY: number }
  | { kind: "mesh"; id: string; index: number };

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 8;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** Screen-space insets taken by the floating UI, so fitting avoids hiding content under panels. */
const INSETS = { left: 256, right: 336, top: 56, bottom: 96 };

export function fitViewport(nodes: CanvasNode[], width: number, height: number): Viewport | null {
  if (nodes.length === 0 || width === 0) return null;
  const minX = Math.min(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const maxX = Math.max(...nodes.map((n) => n.x + n.width));
  const maxY = Math.max(...nodes.map((n) => n.y + n.height));
  const compact = width < 900;
  const insets = compact ? { left: 16, right: 16, top: 56, bottom: 96 } : INSETS;
  const availW = Math.max(100, width - insets.left - insets.right);
  const availH = Math.max(100, height - insets.top - insets.bottom);
  const zoom = clampZoom(Math.min(availW / (maxX - minX), availH / (maxY - minY), 1));
  return {
    zoom,
    x: insets.left + (availW - (maxX - minX) * zoom) / 2 - minX * zoom,
    y: insets.top + (availH - (maxY - minY) * zoom) / 2 - minY * zoom,
  };
}

export function Canvas({ onDropFiles }: { onDropFiles: (files: File[], at?: { x: number; y: number }) => void }) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState({ width: 0, height: 0 });
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const [spaceDown, setSpaceDown] = React.useState(false);
  const [dropping, setDropping] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [hoverId, setHoverId] = React.useState<string | null>(null);
  const [menu, setMenu] = React.useState<{ x: number; y: number; nodeId: string | null; world: { x: number; y: number } } | null>(null);

  const nodes = useEditor((s) => s.doc.nodes);
  const selectedId = useEditor((s) => s.selectedId);
  const tool = useEditor((s) => s.tool);
  const viewport = useEditor((s) => s.viewport);
  const fitRequest = useEditor((s) => s.fitRequest);
  const { setViewport, select, updateNode, addFrame, setTool, bringToFront } = useEditor.getState();

  // Track container size.
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Zoom-to-fit when requested (once per request, not on every resize).
  const handledFit = React.useRef(0);
  React.useEffect(() => {
    if (!fitRequest || size.width === 0 || handledFit.current === fitRequest) return;
    handledFit.current = fitRequest;
    const vp = fitViewport(useEditor.getState().doc.nodes, size.width, size.height);
    if (vp) setViewport(vp);
  }, [fitRequest, size.width, size.height, setViewport]);

  // Space-to-pan.
  React.useEffect(() => {
    const isTyping = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !isTyping(e.target)) {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const up = (e: KeyboardEvent) => e.code === "Space" && setSpaceDown(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Wheel: pinch / ctrl+wheel zooms around the cursor, plain wheel pans (Figma behaviour).
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      setViewport((vp) => {
        if (e.ctrlKey || e.metaKey) {
          const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
          const zoom = clampZoom(vp.zoom * Math.exp(-delta * 0.01));
          const k = zoom / vp.zoom;
          return { zoom, x: px - (px - vp.x) * k, y: py - (py - vp.y) * k };
        }
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        return { ...vp, x: vp.x - dx, y: vp.y - dy };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setViewport]);

  const toWorld = React.useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current!.getBoundingClientRect();
      return { x: (clientX - rect.left - viewport.x) / viewport.zoom, y: (clientY - rect.top - viewport.y) / viewport.zoom };
    },
    [viewport],
  );

  const panning = tool === "hand" || spaceDown;

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement;
    containerRef.current?.setPointerCapture(e.pointerId);

    if (panning || e.button === 1) {
      setDrag({ kind: "pan", startX: e.clientX, startY: e.clientY, vp: viewport });
      return;
    }

    const world = toWorld(e.clientX, e.clientY);
    if (tool === "frame") {
      setDrag({ kind: "draw", startX: world.x, startY: world.y, curX: world.x, curY: world.y });
      return;
    }

    const meshHandle = target.closest<HTMLElement>("[data-mesh-index]");
    if (meshHandle && selectedId) {
      const index = Number(meshHandle.dataset.meshIndex);
      useEditor.getState().setActiveMeshPoint(index);
      setDrag({ kind: "mesh", id: selectedId, index });
      return;
    }

    const handle = target.closest<HTMLElement>("[data-handle]");
    if (handle && selectedId) {
      const node = nodes.find((n) => n.id === selectedId);
      if (node) {
        setDrag({
          kind: "resize",
          id: node.id,
          corner: handle.dataset.handle as "nw" | "ne" | "sw" | "se",
          startX: world.x,
          startY: world.y,
          node: { x: node.x, y: node.y, width: node.width, height: node.height },
        });
        return;
      }
    }

    const nodeEl = target.closest<HTMLElement>("[data-node-id]");
    if (nodeEl) {
      let id = nodeEl.dataset.nodeId!;
      const node = nodes.find((n) => n.id === id)!;
      if (e.altKey) {
        // Alt-drag duplicates, like Figma: the copy is what moves.
        const copy = { ...structuredClone(node), id: uid(), name: `${node.name} copy` };
        useEditor.getState().change((doc) => ({ nodes: [...doc.nodes, copy] }));
        id = copy.id;
      }
      select(id);
      setDrag({ kind: "move", id, startX: world.x, startY: world.y, nodeX: node.x, nodeY: node.y, moved: false });
      return;
    }

    select(null);
    setDrag({ kind: "pan", startX: e.clientX, startY: e.clientY, vp: viewport });
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!drag) {
      const over = (e.target as HTMLElement).closest<HTMLElement>("[data-node-id]")?.dataset.nodeId ?? null;
      if (over !== hoverId) setHoverId(over);
      return;
    }
    if (drag.kind === "pan") {
      setViewport({ ...drag.vp, x: drag.vp.x + e.clientX - drag.startX, y: drag.vp.y + e.clientY - drag.startY });
      return;
    }
    const world = toWorld(e.clientX, e.clientY);
    if (drag.kind === "draw") {
      setDrag({ ...drag, curX: world.x, curY: world.y });
      return;
    }
    if (drag.kind === "mesh") {
      const node = nodes.find((n) => n.id === drag.id);
      if (node?.kind !== "frame") return;
      const px = Math.round(((world.x - node.x) / node.width) * 1000) / 10;
      const py = Math.round(((world.y - node.y) / node.height) * 1000) / 10;
      const mesh = node.design.mesh.map((p, i) =>
        i === drag.index ? { ...p, x: Math.min(110, Math.max(-10, px)), y: Math.min(110, Math.max(-10, py)) } : p,
      );
      useEditor.getState().updateDesign(drag.id, { mesh }, { coalesce: `mesh:${drag.id}:${drag.index}` });
      return;
    }
    if (drag.kind === "move") {
      let dx = world.x - drag.startX, dy = world.y - drag.startY;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      if (!drag.moved && Math.hypot(dx, dy) * viewport.zoom < 3) return;
      if (!drag.moved) {
        bringToFront(drag.id);
        setDrag({ ...drag, moved: true });
      }
      updateNode(drag.id, { x: Math.round(drag.nodeX + dx), y: Math.round(drag.nodeY + dy) }, { coalesce: `move:${drag.id}` });
      return;
    }
    if (drag.kind === "resize") {
      const { node, corner } = drag;
      const dx = world.x - drag.startX, dy = world.y - drag.startY;
      let { x, y, width, height } = node;
      if (corner.includes("e")) width = node.width + dx;
      if (corner.includes("w")) {
        width = node.width - dx;
      }
      if (corner.includes("s")) height = node.height + dy;
      if (corner.includes("n")) {
        height = node.height - dy;
      }
      if (e.shiftKey) {
        const ratio = node.width / node.height;
        if (Math.abs(width / node.width) > Math.abs(height / node.height)) height = width / ratio;
        else width = height * ratio;
      }
      width = Math.max(16, Math.round(width));
      height = Math.max(16, Math.round(height));
      if (corner.includes("w")) x = node.x + node.width - width;
      if (corner.includes("n")) y = node.y + node.height - height;
      updateNode(drag.id, { x: Math.round(x), y: Math.round(y), width, height }, { coalesce: `resize:${drag.id}` });
    }
  }

  function onPointerUp() {
    if (drag?.kind === "draw") {
      const w = Math.abs(drag.curX - drag.startX), h = Math.abs(drag.curY - drag.startY);
      if (w * viewport.zoom < 8 || h * viewport.zoom < 8) {
        addFrame({ x: Math.round(drag.startX - 540), y: Math.round(drag.startY - 675), width: 1080, height: 1350 });
      } else {
        addFrame({
          x: Math.round(Math.min(drag.startX, drag.curX)),
          y: Math.round(Math.min(drag.startY, drag.curY)),
          width: Math.round(w),
          height: Math.round(h),
        });
      }
      setTool("move");
    }
    setDrag(null);
  }

  const cursor = drag?.kind === "pan" ? "grabbing" : panning ? "grab" : tool === "frame" ? "crosshair" : "default";
  const selected = nodes.find((n) => n.id === selectedId) ?? null;
  const z = viewport.zoom;

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 touch-none overflow-hidden select-none"
      data-testid="canvas"
      style={{ cursor, background: "var(--canvas)" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setHoverId(null)}
      onContextMenu={(e) => {
        e.preventDefault();
        const nodeId = (e.target as HTMLElement).closest<HTMLElement>("[data-node-id]")?.dataset.nodeId ?? null;
        if (nodeId) select(nodeId);
        setMenu({ x: e.clientX, y: e.clientY, nodeId, world: toWorld(e.clientX, e.clientY) });
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
        if (files.length) onDropFiles(files, toWorld(e.clientX, e.clientY));
      }}
    >
      <div style={{ opacity: 0.07 }}>
        <CanvasDotPattern offset={{ x: viewport.x - size.width / 2, y: viewport.y - size.height / 2 }} scale={Math.max(0.5, Math.min(2, z * 2))} />
      </div>

      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${z})`, willChange: "transform" }}
      >
        {nodes.map((node) => (
          <div
            key={node.id}
            data-node-id={node.id}
            className="absolute"
            style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
          >
            {/* Frame title, constant on-screen size like Figma. */}
            <div
              className="absolute left-0 truncate whitespace-nowrap"
              style={{
                bottom: "100%",
                marginBottom: 6 / z,
                fontSize: 12 / z,
                lineHeight: 1.3,
                maxWidth: node.width,
                color: node.id === selectedId ? "var(--selection)" : "color-mix(in oklab, var(--foreground) 55%, transparent)",
              }}
              onDoubleClick={() => setEditingId(node.id)}
            >
              {editingId === node.id ? (
                <input
                  autoFocus
                  defaultValue={node.name}
                  className="rounded-sm bg-[color:var(--muted)] px-1 text-[color:var(--foreground)] outline-none"
                  style={{ fontSize: 12 / z, width: Math.min(node.width, 260 / z) }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onBlur={(e) => {
                    updateNode(node.id, { name: e.currentTarget.value.trim() || node.name });
                    setEditingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") setEditingId(null);
                  }}
                />
              ) : (
                <>
                  {node.kind === "image" ? "◩ " : ""}
                  {node.name}
                </>
              )}
            </div>
            {node.kind === "frame" ? (
              <>
                <FramePreview id={node.id} design={node.design} width={node.width} height={node.height} zoom={z} />
                <SwatchStrip node={node} zoom={z} selected={node.id === selectedId} />
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={node.src} alt={node.name} draggable={false} className="pointer-events-none absolute inset-0 size-full object-fill" />
            )}
          </div>
        ))}

        {hoverId && hoverId !== selectedId && !drag
          ? (() => {
              const h = nodes.find((n) => n.id === hoverId);
              return h ? (
                <div
                  className="pointer-events-none absolute"
                  style={{ left: h.x, top: h.y, width: h.width, height: h.height, outline: `${1.5 / z}px solid var(--selection)` }}
                />
              ) : null;
            })()
          : null}
        {selected ? <SelectionOverlay node={selected} zoom={z} showHandles={!drag || drag.kind !== "move"} /> : null}
        {selected?.kind === "frame" && selected.design.mode === "mesh" && tool === "move" ? (
          <MeshHandles node={selected} zoom={z} dragging={drag?.kind === "mesh" ? drag.index : null} />
        ) : null}

        {drag?.kind === "draw" ? (
          <div
            className="absolute border"
            style={{
              left: Math.min(drag.startX, drag.curX),
              top: Math.min(drag.startY, drag.curY),
              width: Math.abs(drag.curX - drag.startX),
              height: Math.abs(drag.curY - drag.startY),
              borderWidth: 1 / z,
              borderColor: "var(--selection)",
              background: "color-mix(in oklab, var(--selection) 10%, transparent)",
            }}
          />
        ) : null}
      </div>

      {menu ? <NodeMenu menu={menu} onClose={() => setMenu(null)} /> : null}

      {dropping ? (
        <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-xl border-2 border-dashed border-[color:var(--selection)] bg-[color:color-mix(in_oklab,var(--selection)_8%,transparent)]">
          <p className="rounded-md bg-[color:var(--popover)] px-3 py-1.5 text-xs-plus">Drop to extract its gradient</p>
        </div>
      ) : null}
    </div>
  );
}

/** Every color of a frame, listed under it on the canvas (never part of the exported image). Click to copy. */
function SwatchStrip({ node, zoom, selected }: { node: FrameNode; zoom: number; selected: boolean }) {
  const groups = designSwatches(node.design);
  if (node.width * zoom < 120) return null;
  const px = (n: number) => n / zoom;
  return (
    <div
      className="absolute left-0 flex flex-wrap items-center"
      style={{ top: node.height + px(selected ? 34 : 10), maxWidth: node.width, gap: px(4), rowGap: px(4) }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {groups.map((group, gi) => (
        <React.Fragment key={group.label}>
          {gi > 0 ? <span style={{ width: px(1), height: px(14), marginInline: px(3), background: "var(--tint-12)" }} /> : null}
          {group.colors.map((hex, i) => (
            <Hint key={`${group.label}-${i}`} label={`Copy ${hex}`} description={`${group.label} · color ${i + 1}`} side="bottom">
            <button
              type="button"
              onClick={() =>
                navigator.clipboard.writeText(hex).then(
                  () => toast.success(`Copied ${hex}`),
                  () => toast.error("Clipboard is blocked in this browser."),
                )
              }
              className="flex items-center font-mono text-[color:color-mix(in_oklab,var(--foreground)_70%,transparent)] hover:bg-[color:var(--tint-8)] hover:text-[color:var(--foreground)]"
              style={{ gap: px(5), padding: `${px(2)}px ${px(5)}px ${px(2)}px ${px(3)}px`, borderRadius: px(4), fontSize: px(11), lineHeight: 1.2 }}
            >
              <span style={{ width: px(10), height: px(10), borderRadius: px(3), background: hex, boxShadow: `inset 0 0 0 ${px(1)}px var(--tint-15)` }} />
              {hex}
            </button>
            </Hint>
          ))}
        </React.Fragment>
      ))}
    </div>
  );
}

function NodeMenu({
  menu,
  onClose,
}: {
  menu: { x: number; y: number; nodeId: string | null; world: { x: number; y: number } };
  onClose: () => void;
}) {
  const s = useEditor.getState();
  const node = s.doc.nodes.find((n) => n.id === menu.nodeId);
  const sep = { kind: "separator" as const };
  let items: MenuItem[];
  if (node?.kind === "frame") {
    const exportAt = async (w: number, h: number) => {
      const id = toast.loading(`Rendering ${w} × ${h}…`);
      try {
        downloadBlob(await exportPng(node.design, w, h), `${slug(node.name)}-${w}x${h}.png`);
        toast.success("PNG downloaded", { id });
      } catch {
        toast.error("Export failed", { id });
      }
    };
    items = [
      ...(node.design.mode === "horizon"
        ? ([{ kind: "item", label: "Split into sky + ground frames", onSelect: () => s.splitFrame(node.id) }, sep] as MenuItem[])
        : []),
      { kind: "item", label: "Randomize colors", shortcut: "R", onSelect: () => s.randomize(node.id) },
      { kind: "item", label: "Generate 4 variations", shortcut: "⇧R", onSelect: () => s.variations(node.id) },
      sep,
      { kind: "item", label: "Export PNG", shortcut: "⌘E", onSelect: () => exportAt(node.width, node.height) },
      { kind: "item", label: "Export 4K wallpaper", onSelect: () => exportAt(3840, 2160) },
      { kind: "item", label: "Export MacBook Pro 16″", onSelect: () => exportAt(3456, 2234) },
      {
        kind: "item",
        label: "Copy as CSS",
        onSelect: () =>
          navigator.clipboard.writeText(designToCssSnippet(node.design, node.name)).then(
            () => toast.success("CSS copied"),
            () => toast.error("Clipboard is blocked in this browser."),
          ),
      },
      sep,
      { kind: "item", label: "Duplicate", shortcut: "⌘D", onSelect: () => s.duplicate(node.id) },
      { kind: "item", label: "Bring to front", onSelect: () => s.bringToFront(node.id) },
      { kind: "item", label: "Delete", shortcut: "⌫", danger: true, onSelect: () => s.removeNode(node.id) },
    ];
  } else if (node?.kind === "image") {
    items = [
      { kind: "item", label: "Duplicate", shortcut: "⌘D", onSelect: () => s.duplicate(node.id) },
      { kind: "item", label: "Bring to front", onSelect: () => s.bringToFront(node.id) },
      { kind: "item", label: "Delete", shortcut: "⌫", danger: true, onSelect: () => s.removeNode(node.id) },
    ];
  } else {
    items = [
      {
        kind: "item",
        label: "New frame here",
        shortcut: "F",
        onSelect: () => s.addFrame({ x: Math.round(menu.world.x - 540), y: Math.round(menu.world.y - 675), width: 1080, height: 1350 }),
      },
      { kind: "item", label: "Zoom to fit", shortcut: "⇧1", onSelect: s.requestFit },
      sep,
      { kind: "item", label: "Undo", shortcut: "⌘Z", disabled: s.past.length === 0, onSelect: s.undo },
      { kind: "item", label: "Redo", shortcut: "⇧⌘Z", disabled: s.future.length === 0, onSelect: s.redo },
    ];
  }
  return <CanvasContextMenu x={menu.x} y={menu.y} items={items} onClose={onClose} />;
}

function MeshHandles({ node, zoom, dragging }: { node: FrameNode; zoom: number; dragging: number | null }) {
  const active = useEditor((s) => s.activeMeshPoint);
  const size = 18 / zoom;
  return (
    <div className="pointer-events-none absolute" style={{ left: node.x, top: node.y, width: node.width, height: node.height }}>
      {node.design.mesh.map((p, i) => {
        const isActive = i === active;
        return (
          <React.Fragment key={i}>
            {isActive ? (
              <div
                className="absolute rounded-full border border-dashed"
                style={{
                  left: `${p.x}%`,
                  top: `${p.y}%`,
                  width: (p.radius / 100) * (node.design.blend / 100) * Math.min(node.width, node.height) * 2,
                  height: (p.radius / 100) * (node.design.blend / 100) * Math.min(node.width, node.height) * 2,
                  translate: "-50% -50%",
                  borderWidth: 1 / zoom,
                  borderColor: "rgb(255 255 255 / 55%)",
                }}
              />
            ) : null}
            <div
              data-mesh-index={i}
              className="pointer-events-auto absolute rounded-full"
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                width: size,
                height: size,
                translate: "-50% -50%",
                background: p.color,
                cursor: dragging === i ? "grabbing" : "grab",
                boxShadow: `0 0 0 ${2 / zoom}px #fff, 0 0 0 ${(isActive ? 4 : 2.5) / zoom}px ${isActive ? "var(--selection)" : "rgb(0 0 0 / 35%)"}, 0 ${2 / zoom}px ${8 / zoom}px rgb(0 0 0 / 35%)`,
              }}
            />
          </React.Fragment>
        );
      })}
    </div>
  );
}

function SelectionOverlay({ node, zoom, showHandles }: { node: CanvasNode; zoom: number; showHandles: boolean }) {
  const hs = 8 / zoom;
  const corners = [
    { id: "nw", left: -hs / 2, top: -hs / 2, cursor: "nwse-resize" },
    { id: "ne", left: node.width - hs / 2, top: -hs / 2, cursor: "nesw-resize" },
    { id: "sw", left: -hs / 2, top: node.height - hs / 2, cursor: "nesw-resize" },
    { id: "se", left: node.width - hs / 2, top: node.height - hs / 2, cursor: "nwse-resize" },
  ];
  return (
    <div className="pointer-events-none absolute" style={{ left: node.x, top: node.y, width: node.width, height: node.height }}>
      <div className="absolute inset-0" style={{ outline: `${1.5 / zoom}px solid var(--selection)` }} />
      {showHandles
        ? corners.map((c) => (
            <div
              key={c.id}
              data-handle={c.id}
              className="pointer-events-auto absolute bg-white"
              style={{ left: c.left, top: c.top, width: hs, height: hs, border: `${1.5 / zoom}px solid var(--selection)`, cursor: c.cursor }}
            />
          ))
        : null}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-sm whitespace-nowrap text-white tabular-nums"
        style={{
          top: node.height + 8 / zoom,
          fontSize: 11 / zoom,
          padding: `${1 / zoom}px ${5 / zoom}px`,
          background: "var(--selection)",
          borderRadius: 3 / zoom,
        }}
      >
        {Math.round(node.width)} × {Math.round(node.height)}
      </div>
    </div>
  );
}
