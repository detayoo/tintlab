"use client";

import { create } from "zustand";
import { get as idbGet, set as idbSet } from "idb-keyval";

import { randomizeDesign, varyDesign } from "@/lib/gradient/random";
import {
  defaultDesign,
  type CanvasNode,
  type FrameNode,
  type GradientDesign,
  type ImageNode,
} from "@/lib/gradient/types";

export type Tool = "move" | "hand" | "frame";
export type Viewport = { x: number; y: number; zoom: number };

type Doc = { nodes: CanvasNode[] };

type EditorState = {
  doc: Doc;
  past: Doc[];
  future: Doc[];
  selectedId: string | null;
  tool: Tool;
  viewport: Viewport;
  hydrated: boolean;
  /** Bumped to ask the canvas to zoom-to-fit after layout-changing events. */
  fitRequest: number;
  /** Index of the mesh point being edited on the selected frame. */
  activeMeshPoint: number;
  setActiveMeshPoint: (i: number) => void;

  setTool: (tool: Tool) => void;
  setViewport: (v: Viewport | ((v: Viewport) => Viewport)) => void;
  select: (id: string | null) => void;
  requestFit: () => void;

  /** Mutate the document. `coalesce` merges rapid edits (slider drags) into one undo step. */
  change: (fn: (doc: Doc) => Doc, opts?: { coalesce?: string }) => void;
  updateNode: (id: string, patch: Partial<CanvasNode>, opts?: { coalesce?: string }) => void;
  updateDesign: (id: string, patch: Partial<GradientDesign>, opts?: { coalesce?: string }) => void;
  addFrame: (frame?: Partial<FrameNode>) => string;
  addImage: (image: Omit<ImageNode, "id" | "kind" | "x" | "y"> & Partial<Pick<ImageNode, "x" | "y">>) => string;
  removeNode: (id: string) => void;
  duplicate: (id: string) => string | null;
  randomize: (id: string) => void;
  variations: (id: string, count?: number) => void;
  bringToFront: (id: string) => void;
  undo: () => void;
  redo: () => void;
  hydrate: () => Promise<void>;
};

/** Older documents stored "Lagos / 6.00pm" as hard-coded defaults; move them to the new color labels. */
function migrateLabels(labels: Partial<GradientDesign["labels"]> | undefined): GradientDesign["labels"] {
  const merged = { ...defaultDesign.labels, ...labels };
  // Saved frames from before the One/Two option used a left/right pair; one label is the new default.
  if (labels && labels.count === undefined) merged.count = 1;
  if (!labels?.source) {
    const wasOldDefault = labels?.city === "Lagos" && labels?.time === "6.00pm";
    merged.source = wasOldDefault ? "colors" : "custom";
    if (wasOldDefault) {
      merged.city = "";
      merged.time = "";
    }
  }
  return merged;
}

export const uid = () => Math.random().toString(36).slice(2, 10);

let lastCoalesceKey: string | null = null;
let lastCoalesceAt = 0;

const STORAGE_KEY = "gradient-maker:doc:v1";
const VIEWPORT_KEY = "gradient-maker:viewport:v1";

const initialDoc = (): Doc => ({
  nodes: [
    { kind: "frame", id: "frame-a", name: "Horizon gradient", x: 0, y: 0, width: 1559, height: 2206, design: structuredClone(defaultDesign) },
    {
      kind: "frame",
      id: "frame-b",
      name: "Horizon gradient",
      x: 1559 + 80,
      y: 0,
      width: 1559,
      height: 2206,
      design: {
        ...structuredClone(defaultDesign),
        sky: [
          { color: "#52AABB", position: "0%" },
          { color: "#52AABB", position: "62%" },
          { color: "#A3C24A", position: "100%" },
        ],
        ground: [
          { color: "#5BBDD3", position: "0%" },
          { color: "#5E9AD1", position: "48%" },
          { color: "#9D5A72", position: "82%" },
          { color: "#9D5A72", position: "100%" },
        ],
      },
    },
  ],
});

/** Finds an empty spot to the right of everything on the canvas. */
export function nextFreeX(nodes: CanvasNode[]): number {
  if (nodes.length === 0) return 0;
  return Math.max(...nodes.map((n) => n.x + n.width)) + 80;
}

export const useEditor = create<EditorState>((set, get) => ({
  doc: initialDoc(),
  past: [],
  future: [],
  selectedId: "frame-a",
  tool: "move",
  viewport: { x: 0, y: 0, zoom: 0.25 },
  hydrated: false,
  fitRequest: 0,
  activeMeshPoint: 0,
  setActiveMeshPoint: (i) => set({ activeMeshPoint: i }),

  setTool: (tool) => set({ tool }),
  setViewport: (v) => set((s) => ({ viewport: typeof v === "function" ? v(s.viewport) : v })),
  select: (id) => set((s) => (s.selectedId === id ? s : { selectedId: id, activeMeshPoint: 0 })),
  requestFit: () => set((s) => ({ fitRequest: s.fitRequest + 1 })),

  change: (fn, opts) => {
    const now = performance.now();
    const coalesce = opts?.coalesce && opts.coalesce === lastCoalesceKey && now - lastCoalesceAt < 800;
    lastCoalesceKey = opts?.coalesce ?? null;
    lastCoalesceAt = now;
    set((s) => {
      const next = fn(s.doc);
      if (next === s.doc) return s;
      return {
        doc: next,
        past: coalesce ? s.past : [...s.past.slice(-99), s.doc],
        future: [],
      };
    });
  },

  updateNode: (id, patch, opts) =>
    get().change((doc) => {
      const target = doc.nodes.find((n) => n.id === id);
      const delta = target && patch.width !== undefined && !opts?.coalesce?.startsWith("resize") ? patch.width - target.width : 0;
      return {
        nodes: doc.nodes.map((n) => {
          if (n.id === id) return { ...n, ...patch } as CanvasNode;
          // Push neighbours on the same row so a frame that grows never overlaps them.
          if (target && delta > 0 && n.x >= target.x + target.width && n.y < target.y + target.height && n.y + n.height > target.y) {
            return { ...n, x: n.x + delta };
          }
          return n;
        }),
      };
    }, opts),

  updateDesign: (id, patch, opts) =>
    get().change(
      (doc) => ({
        nodes: doc.nodes.map((n) => (n.id === id && n.kind === "frame" ? { ...n, design: { ...n.design, ...patch } } : n)),
      }),
      opts,
    ),

  addFrame: (frame) => {
    const id = uid();
    const { nodes } = get().doc;
    const node: FrameNode = {
      kind: "frame",
      id,
      name: frame?.design?.mode === "free" ? "Gradient" : frame?.design?.mode === "repeating" ? "Repeating gradient" : "Horizon gradient",
      x: nextFreeX(nodes),
      y: 0,
      width: 1559,
      height: 2206,
      design: structuredClone(defaultDesign),
      ...frame,
    };
    get().change((doc) => ({ nodes: [...doc.nodes, node] }));
    set({ selectedId: id });
    return id;
  },

  addImage: (image) => {
    const id = uid();
    const { nodes } = get().doc;
    const node: ImageNode = { kind: "image", id, x: nextFreeX(nodes), y: 0, ...image };
    get().change((doc) => ({ nodes: [...doc.nodes, node] }));
    return id;
  },

  removeNode: (id) => {
    get().change((doc) => ({ nodes: doc.nodes.filter((n) => n.id !== id) }));
    if (get().selectedId === id) set({ selectedId: null });
  },

  duplicate: (id) => {
    const node = get().doc.nodes.find((n) => n.id === id);
    if (!node) return null;
    const copy = { ...structuredClone(node), id: uid(), x: node.x + node.width + 80, name: `${node.name} copy` };
    // Shift anything that would overlap.
    get().change((doc) => ({
      nodes: [
        ...doc.nodes.map((n) => (n.y === node.y && n.x > node.x ? { ...n, x: n.x + node.width + 80 } : n)),
        copy,
      ],
    }));
    set({ selectedId: copy.id });
    return copy.id;
  },

  randomize: (id) => {
    const node = get().doc.nodes.find((n) => n.id === id);
    if (!node || node.kind !== "frame") return;
    get().updateNode(id, { design: randomizeDesign(node.design) });
  },

  variations: (id, count = 4) => {
    const node = get().doc.nodes.find((n) => n.id === id);
    if (!node || node.kind !== "frame") return;
    const gap = 80;
    const y = node.y + node.height + gap * 2;
    const copies: FrameNode[] = Array.from({ length: count }, (_, i) => ({
      ...structuredClone(node),
      id: uid(),
      name: `${node.name} · v${i + 1}`,
      x: node.x + i * (node.width + gap),
      y,
      design: varyDesign(node.design),
    }));
    get().change((doc) => ({
      nodes: [...doc.nodes.map((n) => (n.y >= y && n.y < y + node.height ? { ...n, y: n.y + node.height + gap } : n)), ...copies],
    }));
    get().requestFit();
  },

  bringToFront: (id) =>
    get().change((doc) => {
      const node = doc.nodes.find((n) => n.id === id);
      return node ? { nodes: [...doc.nodes.filter((n) => n.id !== id), node] } : doc;
    }),

  undo: () =>
    set((s) => {
      const prev = s.past.at(-1);
      if (!prev) return s;
      lastCoalesceKey = null;
      const stillThere = prev.nodes.some((n) => n.id === s.selectedId);
      return { doc: prev, past: s.past.slice(0, -1), future: [s.doc, ...s.future], selectedId: stillThere ? s.selectedId : null };
    }),

  redo: () =>
    set((s) => {
      const next = s.future[0];
      if (!next) return s;
      lastCoalesceKey = null;
      return { doc: next, past: [...s.past, s.doc], future: s.future.slice(1) };
    }),

  hydrate: async () => {
    try {
      const saved = await idbGet<Doc>(STORAGE_KEY);
      if (saved?.nodes?.length) {
        // Back-fill new design fields for documents saved by older versions.
        const nodes = saved.nodes.map((n) =>
          n.kind === "frame"
            ? {
                ...n,
                design: {
                  ...defaultDesign,
                  ...n.design,
                  labels: migrateLabels(n.design.labels),
                  glass: { ...defaultDesign.glass, ...n.design.glass },
                  frost: { ...defaultDesign.frost, ...n.design.frost },
                },
              }
            : n,
        );
        set({ doc: { nodes }, selectedId: nodes.find((n) => n.kind === "frame")?.id ?? null });
      }
    } catch {
      // Storage unavailable (private mode) — start fresh.
    }
    set({ hydrated: true });
    // Restore where the viewer left the canvas (a per-browser convenience).
    try {
      const vp = JSON.parse(localStorage.getItem(VIEWPORT_KEY) ?? "null") as Viewport | null;
      if (vp && Number.isFinite(vp.zoom) && vp.zoom > 0) {
        set({ viewport: vp });
        return;
      }
    } catch {
      // ignore
    }
    get().requestFit();
  },
}));

// Persist the document (debounced) once hydrated.
if (typeof window !== "undefined") {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let vpTimer: ReturnType<typeof setTimeout> | undefined;
  useEditor.subscribe((state, prev) => {
    if (!state.hydrated || state.viewport === prev.viewport) return;
    clearTimeout(vpTimer);
    vpTimer = setTimeout(() => {
      try {
        localStorage.setItem(VIEWPORT_KEY, JSON.stringify(state.viewport));
      } catch {
        // storage unavailable
      }
    }, 300);
  });
  useEditor.subscribe((state, prev) => {
    if (!state.hydrated || state.doc === prev.doc) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      idbSet(STORAGE_KEY, state.doc).catch(() => {});
    }, 400);
  });
}

export const useSelectedNode = () =>
  useEditor((s) => s.doc.nodes.find((n) => n.id === s.selectedId) ?? null);
