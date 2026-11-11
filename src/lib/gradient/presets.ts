import { defaultDesign, defaultFrost, defaultGlass, defaultMesh, type GradientDesign, type GradientStop, type MeshPoint } from "./types";

const s = (...pairs: [string, number][]): GradientStop[] => pairs.map(([color, p]) => ({ color, position: `${p}%` }));

export type Preset = { id: string; name: string; design: GradientDesign; /** Optional frame size the preset is designed for. */ size?: [number, number] };

export const horizonPreset = (sky: GradientStop[], ground: GradientStop[], horizonAt = 46): GradientDesign => ({
  ...defaultDesign,
  mode: "horizon",
  sky,
  ground,
  horizon: horizonAt,
});

const free = (stops: GradientStop[], extra: Partial<GradientDesign> = {}): GradientDesign => ({
  ...defaultDesign,
  mode: "free",
  stops,
  ...extra,
});

const mesh = (points: MeshPoint[], base: string, extra: Partial<GradientDesign> = {}): GradientDesign => ({
  ...defaultDesign,
  mode: "mesh",
  mesh: points,
  meshBase: base,
  labels: { ...defaultDesign.labels, show: false },
  ...extra,
});

export const presets: Preset[] = [
  {
    id: "frosted-sidebar",
    name: "Frosted sidebar",
    design: mesh(
      [
        { x: 8, y: 6, color: "#86A9D8", radius: 34 },
        { x: 70, y: 2, color: "#A9C0E0", radius: 30 },
        { x: 100, y: 26, color: "#C2D2E8", radius: 26 },
        { x: 0, y: 40, color: "#9EB7DA", radius: 22 },
        { x: 50, y: 70, color: "#E6E9EE", radius: 36 },
        { x: 40, y: 100, color: "#ECEDEF", radius: 34 },
      ],
      "#DCE3EC",
      { frost: { ...defaultFrost, show: true }, warp: 30 },
    ),
    size: [560, 1240],
  },
  {
    id: "frosted-wallpaper",
    name: "Frosted wash",
    design: mesh(defaultMesh, "#3F70B5", { frost: { ...defaultFrost, show: true, top: 12, bottom: 70, blur: 4 } }),
    size: [3456, 2234],
  },
  {
    id: "glass-sidebar",
    name: "Glass window",
    design: mesh(defaultMesh, "#3F70B5", { glass: { ...defaultGlass, show: true } }),
    size: [3456, 2234],
  },
  {
    id: "aurora",
    name: "Aurora",
    design: mesh(
      [
        { x: 20, y: 20, color: "#7CFFCB", radius: 30 },
        { x: 75, y: 30, color: "#4A6CFF", radius: 34 },
        { x: 40, y: 80, color: "#B65CFF", radius: 32 },
        { x: 90, y: 90, color: "#0B1B3F", radius: 30 },
      ],
      "#0B1230",
      { warp: 60 },
    ),
  },
  {
    id: "peach-mesh",
    name: "Peach mesh",
    design: mesh(
      [
        { x: 15, y: 10, color: "#FFD3B8", radius: 35 },
        { x: 85, y: 25, color: "#FF8E8E", radius: 30 },
        { x: 30, y: 85, color: "#FFB65C", radius: 32 },
        { x: 80, y: 85, color: "#C86BFA", radius: 30 },
      ],
      "#FFC7A6",
      { grain: 22, colorSpace: "oklab" },
    ),
  },
  // Horizon and Repeating modes are hidden for now; their presets are kept here for later.
  // {
  //   id: "lagos-dusk",
  //   name: "Lagos dusk",
  //   design: horizon(s(["#7856AF", 0], ["#7957AF", 30], ["#D97F6E", 100]), s(["#7CCBC2", 0], ["#E9B98A", 52], ["#7BBF4D", 78], ["#52B536", 100])),
  // },
  // {
  //   id: "lagoon",
  //   name: "Lagoon",
  //   design: horizon(s(["#52AABB", 0], ["#52AABB", 62], ["#A3C24A", 100]), s(["#5BBDD3", 0], ["#5E9AD1", 48], ["#9D5A72", 82], ["#9D5A72", 100])),
  // },
  // {
  //   id: "harmattan",
  //   name: "Harmattan",
  //   design: horizon(s(["#E8D3B0", 0], ["#E9A86A", 100]), s(["#C46A3C", 0], ["#7A3B22", 100]), 58),
  // },
  // {
  //   id: "polar",
  //   name: "Polar night",
  //   design: horizon(s(["#0B1027", 0], ["#283C7A", 70], ["#8FB7E8", 100]), s(["#DCE8F5", 0], ["#93A9C7", 100]), 62),
  // },
  // {
  //   id: "neon-bands",
  //   name: "Neon bands",
  //   design: free(s(["#FF3D7F", 0], ["#FFB86B", 50], ["#3DD6FF", 100]), { mode: "repeating", repeats: 5, mirror: true, angle: 160 }),
  // },
  {
    id: "aperture",
    name: "Aperture",
    design: free(s(["#FFF4D6", 0], ["#FF8A3D", 35], ["#6B1F7A", 75], ["#120A2A", 100]), { gradientType: "radial", centerY: 80, scale: 90 }),
  },
  {
    id: "prism",
    name: "Prism",
    design: free(s(["#FF5E5E", 0], ["#FFD25E", 25], ["#5EFFA1", 50], ["#5E8CFF", 75], ["#FF5E5E", 100]), { gradientType: "angular", angle: 0 }),
  },
  {
    id: "gem",
    name: "Gem",
    design: free(s(["#E8FFF7", 0], ["#38D9A9", 40], ["#0B5D6B", 100]), { gradientType: "diamond", scale: 110 }),
  },
  {
    id: "grainy-peach",
    name: "Grainy peach",
    design: free(s(["#FFD6C2", 0], ["#FF9A8B", 45], ["#8E5BD9", 100]), { angle: 135, grain: 35, colorSpace: "oklab" }),
  },
];
