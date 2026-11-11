import type { GradientStop, GradientType } from "@/toolcraft/ui";

export type { GradientStop, GradientType };

export type GradientMode = "horizon" | "repeating" | "free";
export type ColorSpace = "srgb" | "oklab";

export type LabelSettings = {
  show: boolean;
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
  /** Global look. */
  hueOffset: number; // -180..180
  saturation: number; // 0..200 (%)
  grain: number; // 0..100
  colorSpace: ColorSpace;
  randomizeEveryStop: boolean;
  labels: LabelSettings;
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
  show: true,
  city: "Lagos",
  time: "6.00pm",
  color: "#FFFFFF",
  size: 4.2,
  weight: 400,
  position: 50,
  inset: 4,
};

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
  hueOffset: 0,
  saturation: 100,
  grain: 0,
  colorSpace: "srgb",
  randomizeEveryStop: true,
  labels: defaultLabels,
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
