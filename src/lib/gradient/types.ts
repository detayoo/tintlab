import type { GradientStop, GradientType } from "@/toolcraft/ui";

export type { GradientStop, GradientType };

export type GradientMode = "horizon" | "repeating" | "free" | "mesh";

/** A soft color blob for mesh mode. x / y / radius are % of the frame. */
export type MeshPoint = { x: number; y: number; color: string; radius: number };

/** Full-frame frosted wash: blurs the gradient and lays a tint veil that fades top → bottom. */
export type FrostSettings = {
  show: boolean;
  blur: number; // % of the frame's shorter side
  tint: string;
  top: number; // veil opacity at the top, 0..100
  bottom: number; // veil opacity at the bottom, 0..100
};

/** A frosted-glass panel composited over the gradient (e.g. an app sidebar). Values in %. */
export type GlassSettings = {
  show: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number; // % of the frame's shorter side
  blur: number; // % of the frame's shorter side
  tint: string;
  tintTop: number; // 0..100 opacity at the top edge
  tintBottom: number; // 0..100 opacity at the bottom edge
  edge: number; // 0..100 highlight stroke strength
};
export type ColorSpace = "srgb" | "oklab";

/** What the in-image labels display. Hex codes are never drawn into images; they live on the canvas. */
export type LabelSource = "time" | "custom";

export type LabelSettings = {
  show: boolean;
  source: LabelSource;
  /** One combined label (default) or a left / right pair. */
  count: 1 | 2;
  /** Custom left / right text (used when source is "custom"). */
  city: string;
  time: string;
  color: string;
  /** Font size as a fraction of the frame's shorter side ×100. */
  size: number;
  weight: number;
  /** Vertical position in %, only used outside horizon mode. */
  position: number;
  /** Horizontal inset in % of width. */
  inset: number;
};

export type GradientDesign = {
  mode: GradientMode;
  /** Free / repeating gradient. */
  stops: GradientStop[];
  gradientType: GradientType;
  angle: number;
  centerX: number; // 0..100
  centerY: number; // 0..100
  scale: number; // 10..400 (%)
  repeats: number;
  mirror: boolean;
  /** Horizon mode. */
  sky: GradientStop[];
  ground: GradientStop[];
  horizon: number; // 0..100 (% from top)
  softness: number; // 0..100
  /** Mesh mode. */
  mesh: MeshPoint[];
  meshBase: string;
  warp: number; // 0..100
  blend: number; // 25..300 (%), global blob size multiplier
  /** Global look. */
  hueOffset: number; // -180..180
  saturation: number; // 0..200 (%)
  grain: number; // 0..100
  colorSpace: ColorSpace;
  randomizeEveryStop: boolean;
  labels: LabelSettings;
  frost: FrostSettings;
  glass: GlassSettings;
};

export type FrameNode = {
  kind: "frame";
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  design: GradientDesign;
  /** Image node this gradient was extracted from, if any. */
  sourceImageId?: string;
};

export type ExtractionSummary = {
  model: string;
  confidence: number;
  maxStops: number;
};

export type ImageNode = {
  kind: "image";
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  src: string; // data URL
  extraction?: ExtractionSummary;
};

export type CanvasNode = FrameNode | ImageNode;

export const defaultLabels: LabelSettings = {
  show: false,
  source: "custom",
  count: 1,
  city: "",
  time: "",
  color: "#FFFFFF",
  size: 4.2,
  weight: 400,
  position: 50,
  inset: 4,
};

export const defaultFrost: FrostSettings = {
  show: false,
  blur: 6,
  tint: "#F3F5F9",
  top: 22,
  bottom: 86,
};

export const defaultGlass: GlassSettings = {
  show: false,
  x: 10,
  y: 14,
  width: 21.5,
  height: 72,
  radius: 1.6,
  blur: 4,
  tint: "#FFFFFF",
  tintTop: 18,
  tintBottom: 62,
  edge: 45,
};

export const defaultMesh: MeshPoint[] = [
  { x: 50, y: 4, color: "#A9C6E6", radius: 42 },
  { x: 92, y: 18, color: "#5D8FD0", radius: 34 },
  { x: 6, y: 30, color: "#7FA7D9", radius: 30 },
  { x: 58, y: 62, color: "#C3D7EC", radius: 22 },
  { x: 14, y: 92, color: "#1D4F9C", radius: 36 },
  { x: 90, y: 88, color: "#2B66B9", radius: 34 },
];

export const defaultDesign: GradientDesign = {
  mode: "horizon",
  stops: [
    { color: "#B0805A", position: "0%" },
    { color: "#B85FD0", position: "35%" },
    { color: "#9FE3C3", position: "70%" },
    { color: "#1222B8", position: "100%" },
  ],
  gradientType: "linear",
  angle: 180,
  centerX: 50,
  centerY: 50,
  scale: 100,
  repeats: 4,
  mirror: true,
  sky: [
    { color: "#7856AF", position: "0%" },
    { color: "#7957AF", position: "30%" },
    { color: "#D97F6E", position: "100%" },
  ],
  ground: [
    { color: "#7CCBC2", position: "0%" },
    { color: "#E9B98A", position: "52%" },
    { color: "#7BBF4D", position: "78%" },
    { color: "#52B536", position: "100%" },
  ],
  horizon: 45.7,
  softness: 0,
  mesh: defaultMesh,
  meshBase: "#3F70B5",
  warp: 35,
  blend: 100,
  hueOffset: 0,
  saturation: 100,
  grain: 0,
  colorSpace: "srgb",
  randomizeEveryStop: true,
  labels: defaultLabels,
  frost: defaultFrost,
  glass: defaultGlass,
};

export const sizePresets = [
  { label: "MacBook Pro 16″", value: "3456x2234" },
  { label: "4K UHD", value: "3840x2160" },
  { label: "Phone wallpaper", value: "1179x2556" },
  { label: "Story 9:16", value: "1080x1920" },
  { label: "Portrait 4:5", value: "1080x1350" },
  { label: "Square", value: "1080x1080" },
  { label: "Desktop 16:9", value: "2560x1440" },
  { label: "Ultrawide", value: "3440x1440" },
  { label: "OG image", value: "1200x630" },
  { label: "Tall poster", value: "1559x2206" },
] as const;

/** Wallpaper-grade downloads. Each re-renders the design procedurally at full resolution. */
export const wallpaperExports = [
  { id: "mbp16", label: "MacBook Pro 16″", detail: "3456 × 2234", width: 3456, height: 2234 },
  { id: "4k", label: "4K UHD", detail: "3840 × 2160", width: 3840, height: 2160 },
  { id: "5k", label: "5K", detail: "5120 × 2880", width: 5120, height: 2880 },
  { id: "6k", label: "6K Pro Display", detail: "6016 × 3384", width: 6016, height: 3384 },
  { id: "4k-portrait", label: "4K portrait", detail: "2160 × 3840", width: 2160, height: 3840 },
] as const;
