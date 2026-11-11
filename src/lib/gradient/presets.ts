import { defaultDesign, type GradientDesign, type GradientStop } from "./types";

const s = (...pairs: [string, number][]): GradientStop[] => pairs.map(([color, p]) => ({ color, position: `${p}%` }));

export type Preset = { id: string; name: string; design: GradientDesign };

const horizon = (sky: GradientStop[], ground: GradientStop[], horizonAt = 46): GradientDesign => ({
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

export const presets: Preset[] = [
  {
    id: "lagos-dusk",
    name: "Lagos dusk",
    design: horizon(s(["#7856AF", 0], ["#7957AF", 30], ["#D97F6E", 100]), s(["#7CCBC2", 0], ["#E9B98A", 52], ["#7BBF4D", 78], ["#52B536", 100])),
  },
  {
    id: "lagoon",
    name: "Lagoon",
    design: horizon(s(["#52AABB", 0], ["#52AABB", 62], ["#A3C24A", 100]), s(["#5BBDD3", 0], ["#5E9AD1", 48], ["#9D5A72", 82], ["#9D5A72", 100])),
  },
  {
    id: "harmattan",
    name: "Harmattan",
    design: horizon(s(["#E8D3B0", 0], ["#E9A86A", 100]), s(["#C46A3C", 0], ["#7A3B22", 100]), 58),
  },
  {
    id: "polar",
    name: "Polar night",
    design: horizon(s(["#0B1027", 0], ["#283C7A", 70], ["#8FB7E8", 100]), s(["#DCE8F5", 0], ["#93A9C7", 100]), 62),
  },
  {
    id: "neon-bands",
    name: "Neon bands",
    design: free(s(["#FF3D7F", 0], ["#FFB86B", 50], ["#3DD6FF", 100]), { mode: "repeating", repeats: 5, mirror: true, angle: 160 }),
  },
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
