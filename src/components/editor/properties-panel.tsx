"use client";

import * as React from "react";
import { toast } from "sonner";
import { track } from "@vercel/analytics";

import {
  ActionsControl,
  ColorControl,
  GradientControl,
  Panel,
  PanelSection,
  SegmentedControl,
  SelectControl,
  SliderControl,
  SwitchControl,
  TextInputControl,
  type ControlChangeMeta,
} from "@/toolcraft/ui";
import { useEditor, useSelectedNode } from "@/store/editor";
import { defaultDesign, sizePresets, type FrameNode, type GradientDesign, type ImageNode } from "@/lib/gradient/types";
import { presets } from "@/lib/gradient/presets";
import { designToCss, designToCssSnippet, designToTokens } from "@/lib/gradient/css";
import { defaultFrost, defaultGlass, type FrostSettings, type GlassSettings, type LabelSource } from "@/lib/gradient/types";
import { labelText } from "@/lib/gradient/render";
import { ExportSection } from "./export-section";
import { ImageInspector } from "./image-inspector";

const coalesceKey = (meta: ControlChangeMeta | undefined, fallback: string) =>
  meta?.history === "merge" ? meta.historyGroup ?? fallback : fallback;

function PresetGrid({ onPick }: { onPick: (design: GradientDesign, size?: [number, number]) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5" data-testid="presets">
      {presets.map((preset) => {
        const d = preset.design;
        const css = designToCss(d);
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              track("preset_applied", { preset: preset.id });
              onPick(structuredClone(d), preset.size);
            }}
            className="group flex flex-col gap-1 rounded-md p-1 text-left hover:bg-[color:var(--tint-5)]"
          >
            <span className="block h-11 w-full rounded-[5px] ring-1 ring-[color:var(--tint-10)] transition-transform duration-150 group-active:scale-[0.97]" style={{ background: css }} />
            <span className="truncate text-2xs text-[color:var(--muted-foreground)] group-hover:text-[color:var(--foreground)]">{preset.name}</span>
          </button>
        );
      })}
    </div>
  );
}

function FrameProperties({ frame }: { frame: FrameNode }) {
  const { updateDesign, updateNode, randomize, variations } = useEditor.getState();
  const d = frame.design;
  const set = (patch: Partial<GradientDesign>, key = Object.keys(patch).join(",")) =>
    updateDesign(frame.id, patch, { coalesce: `${frame.id}:${key}` });
  const [labelsCollapsed, setLabelsCollapsed] = React.useState(!d.labels.show);

  const sizeValue = `${frame.width}x${frame.height}`;
  const sizeOptions = [
    ...(sizePresets.some((p) => p.value === sizeValue) ? [] : [{ label: `Custom · ${frame.width}×${frame.height}`, value: sizeValue }]),
    ...sizePresets.map((p) => ({ label: `${p.label} · ${p.value.replace("x", "×")}`, value: p.value })),
  ];

  const isFree = d.mode === "free" || d.mode === "repeating";
  const hasCenter = isFree && d.gradientType !== "linear";

  return (
    <Panel
      title={frame.name}
      className="max-h-full w-[312px] max-w-full"
      defaultCollapsed={isCompactScreen()}
      onResetControls={() => updateDesign(frame.id, { ...structuredClone(defaultDesign), labels: d.labels })}
      contentTransitionSuppressionKey={frame.id}
    >
      <PanelSection title="Gradient" description="Create one gradient, then adjust its values live.">
        <SegmentedControl
          name="Mode"
          value={d.mode}
          options={[
            // Hidden for now — re-enable to bring these modes back:
            // { label: "Horizon", value: "horizon" },
            // { label: "Repeating", value: "repeating" },
            { label: "Gradient", value: "free" },
            { label: "Mesh", value: "mesh" },
          ]}
          onValueChange={(mode) => updateDesign(frame.id, { mode: mode as GradientDesign["mode"] })}
        />
        {d.mode === "mesh" ? (
          <MeshControls frame={frame} />
        ) : d.mode === "horizon" ? (
          <>
            <GradientControl
              key={`${frame.id}-sky`}
              name="Sky"
              showToolbar={false}
              stops={d.sky}
              onValueChange={(v, meta) => set({ sky: [...v.stops] }, coalesceKey(meta, "sky"))}
            />
            <GradientControl
              key={`${frame.id}-ground`}
              name="Ground"
              showToolbar={false}
              stops={d.ground}
              onValueChange={(v, meta) => set({ ground: [...v.stops] }, coalesceKey(meta, "ground"))}
            />
            <SliderControl name="Horizon" min={5} max={95} step={0.1} unit="%" value={d.horizon} onValueChange={(v) => set({ horizon: v })} />
            <SliderControl name="Softness" min={0} max={100} step={1} unit="%" value={d.softness} onValueChange={(v) => set({ softness: v })} />
            <ActionsControl
              name="Split"
              showLabel={false}
              buttonColumns={1}
              actions={[{ value: "split", label: "Split into two standalone frames" }]}
              onAction={() => useEditor.getState().splitFrame(frame.id)}
            />
          </>
        ) : (
          <>
            <GradientControl
              key={`${frame.id}-stops`}
              name="Type"
              stops={d.stops}
              gradientType={d.gradientType}
              angle={d.angle}
              onValueChange={(v, meta) =>
                set({ stops: [...v.stops], gradientType: v.gradientType, angle: v.angle }, coalesceKey(meta, "stops"))
              }
            />
            {d.gradientType !== "radial" ? (
              <SliderControl name="Angle" min={0} max={360} step={1} unit="°" value={d.angle} onValueChange={(v) => set({ angle: v })} />
            ) : null}
            {d.mode === "repeating" ? (
              <>
                <SliderControl name="Repeats" min={1} max={24} step={1} variant="discrete" value={d.repeats} onValueChange={(v) => set({ repeats: v })} />
                <SwitchControl name="Mirror bands" checked={d.mirror} onCheckedChange={(v) => set({ mirror: v })} />
              </>
            ) : null}
            {hasCenter ? (
              <>
                <SliderControl name="Center X" min={0} max={100} step={1} unit="%" value={d.centerX} onValueChange={(v) => set({ centerX: v })} />
                <SliderControl name="Center Y" min={0} max={100} step={1} unit="%" value={d.centerY} onValueChange={(v) => set({ centerY: v })} />
              </>
            ) : null}
            {d.gradientType !== "angular" ? (
              <SliderControl name="Scale" min={10} max={400} step={1} unit="%" value={d.scale} onValueChange={(v) => set({ scale: v })} />
            ) : null}
          </>
        )}
      </PanelSection>

      <FrostSection frame={frame} />

      <PanelSection title="Color">
        <SliderControl name="Hue offset" min={-180} max={180} step={1} unit="°" value={d.hueOffset} onValueChange={(v) => set({ hueOffset: v })} />
        <SliderControl name="Saturation" min={0} max={200} step={1} unit="%" value={d.saturation} onValueChange={(v) => set({ saturation: v })} />
        <SliderControl name="Grain" min={0} max={100} step={1} unit="%" value={d.grain} onValueChange={(v) => set({ grain: v })} />
        <SegmentedControl
          name="Blend"
          value={d.colorSpace}
          options={[
            { label: "sRGB", value: "srgb" },
            { label: "OKLab", value: "oklab" },
          ]}
          onValueChange={(v) => updateDesign(frame.id, { colorSpace: v as GradientDesign["colorSpace"] })}
        />
        <SwitchControl
          name="Randomize every stop"
          checked={d.randomizeEveryStop}
          onCheckedChange={(v) => updateDesign(frame.id, { randomizeEveryStop: v })}
        />
        <ActionsControl
          name="Iterate"
          buttonColumns={2}
          actions={[
            { value: "randomize", label: "Randomize" },
            { value: "variations", label: "4 variations" },
          ]}
          onAction={(value) => (value === "randomize" ? randomize(frame.id) : variations(frame.id))}
        />
      </PanelSection>

      <GlassSection frame={frame} />

      <PanelSection title="Presets">
        <PresetGrid
          onPick={(design, size) => {
            updateDesign(frame.id, { ...design, labels: { ...d.labels, show: design.mode === "mesh" ? false : d.labels.show } });
            if (size) updateNode(frame.id, { width: size[0], height: size[1] });
          }}
        />
      </PanelSection>

      <PanelSection title="Size">
        <SelectControl
          name="Preset"
          value={sizeValue}
          options={sizeOptions}
          onValueChange={(value) => {
            const [w, h] = value.split("x").map(Number);
            if (w && h) updateNode(frame.id, { width: w, height: h });
          }}
        />
        <TextInputControl
          inputsPerRow={2}
          inputs={[
            {
              name: "Width",
              value: String(frame.width),
              commitOnBlur: true,
              onValueChange: (v) => {
                const n = Math.round(Number(v));
                if (n >= 16 && n <= 12000) updateNode(frame.id, { width: n });
              },
            },
            {
              name: "Height",
              value: String(frame.height),
              commitOnBlur: true,
              onValueChange: (v) => {
                const n = Math.round(Number(v));
                if (n >= 16 && n <= 12000) updateNode(frame.id, { height: n });
              },
            },
          ]}
        />
        <ActionsControl
          name="Orientation"
          showLabel={false}
          actions={[{ value: "swap", label: "Swap width and height" }]}
          onAction={() => updateNode(frame.id, { width: frame.height, height: frame.width })}
        />
      </PanelSection>

      <PanelSection
        title="Labels"
        description="Optional text drawn into the image. Color codes are listed under each frame on the canvas instead."
        collapsible
        collapsed={labelsCollapsed}
        onCollapsedChange={setLabelsCollapsed}
      >
        <SwitchControl name="Show labels" checked={d.labels.show} onCheckedChange={(v) => set({ labels: { ...d.labels, show: v } })} />
        {d.labels.show ? (
          <>
            <SegmentedControl
              name="Label text"
              value={d.labels.source}
              options={[
                { label: "Custom", value: "custom" },
                { label: "Local time", value: "time" },
              ]}
              onValueChange={(v) => {
                const source = v as LabelSource;
                // Seed custom text from whatever is showing now, so switching never blanks the frame.
                const [left = "", right = ""] = labelText(d);
                updateDesign(frame.id, {
                  labels: { ...d.labels, source, ...(source === "custom" && !d.labels.city && !d.labels.time ? { city: left, time: right } : {}) },
                });
              }}
            />
            <SegmentedControl
              name="Labels"
              value={String(d.labels.count)}
              options={[
                { label: "One", value: "1" },
                { label: "Two", value: "2" },
              ]}
              onValueChange={(v) => updateDesign(frame.id, { labels: { ...d.labels, count: v === "2" ? 2 : 1 } })}
            />
            {d.labels.source === "custom" ? (
              d.labels.count === 2 ? (
                <TextInputControl
                  inputsPerRow={2}
                  inputs={[
                    { name: "Left", value: d.labels.city, onValueChange: (v) => set({ labels: { ...d.labels, city: v } }, "labels.city") },
                    { name: "Right", value: d.labels.time, onValueChange: (v) => set({ labels: { ...d.labels, time: v } }, "labels.time") },
                  ]}
                />
              ) : (
                <TextInputControl name="Text" value={d.labels.city} onValueChange={(v) => set({ labels: { ...d.labels, city: v } }, "labels.city")} />
              )
            ) : null}
            <ColorControl name="Text color" hex={d.labels.color} onValueChange={(v) => set({ labels: { ...d.labels, color: v.hex } }, "labels.color")} />
            <SliderControl name="Text size" min={1} max={12} step={0.1} value={d.labels.size} onValueChange={(v) => set({ labels: { ...d.labels, size: v } }, "labels.size")} />
            <SliderControl name="Side inset" min={0} max={25} step={0.5} unit="%" value={d.labels.inset} onValueChange={(v) => set({ labels: { ...d.labels, inset: v } }, "labels.inset")} />
            {d.mode !== "horizon" ? (
              <SliderControl name="Position" min={0} max={95} step={0.5} unit="%" value={d.labels.position} onValueChange={(v) => set({ labels: { ...d.labels, position: v } }, "labels.position")} />
            ) : null}
            <SegmentedControl
              name="Weight"
              value={String(d.labels.weight)}
              options={[
                { label: "Light", value: "300" },
                { label: "Regular", value: "400" },
                { label: "Medium", value: "500" },
                { label: "Bold", value: "700" },
              ]}
              onValueChange={(v) => updateDesign(frame.id, { labels: { ...d.labels, weight: Number(v) } })}
            />
          </>
        ) : null}
      </PanelSection>

      <ExportSection frame={frame} />

      <PanelSection actionGroup="primary">
        <ActionsControl
          name="Quick export"
          showLabel={false}
          buttonColumns={2}
          actions={[
            { value: "css", label: "Copy CSS", icon: "copy" },
            { value: "json", label: "Copy JSON", icon: "copy" },
          ]}
          onAction={async (value) => {
            const text = value === "css" ? designToCssSnippet(frame.design, frame.name) : JSON.stringify(designToTokens(frame.design), null, 2);
            try {
              await navigator.clipboard.writeText(text);
              toast.success(value === "css" ? "CSS copied" : "Gradient JSON copied");
            } catch {
              toast.error("Clipboard is blocked in this browser.");
            }
          }}
        />
      </PanelSection>
    </Panel>
  );
}

function MeshControls({ frame }: { frame: FrameNode }) {
  const d = frame.design;
  const active = useEditor((s) => s.activeMeshPoint);
  const { updateDesign, setActiveMeshPoint } = useEditor.getState();
  const index = Math.min(active, d.mesh.length - 1);
  const point = d.mesh[index];
  const setMesh = (mesh: GradientDesign["mesh"], key: string) => updateDesign(frame.id, { mesh }, { coalesce: `${frame.id}:mesh:${key}` });
  const patchPoint = (patch: Partial<(typeof d.mesh)[number]>, key: string) =>
    setMesh(d.mesh.map((p, i) => (i === index ? { ...p, ...patch } : p)), `${index}:${key}`);

  return (
    <>
      <div className="flex flex-col gap-2" data-testid="mesh-points">
        <div className="flex items-center justify-between text-xs-plus text-[color:var(--muted-foreground)]">
          <span>Points</span>
          <span className="text-2xs">Drag them on the canvas</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {d.mesh.map((p, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Edit point ${i + 1}`}
              aria-pressed={i === index}
              onClick={() => setActiveMeshPoint(i)}
              className="size-7 rounded-full ring-1 ring-[color:var(--tint-15)] transition-transform duration-100 active:scale-95"
              style={{ background: p.color, boxShadow: i === index ? "0 0 0 2px var(--popover), 0 0 0 4px var(--selection)" : undefined }}
            />
          ))}
          {d.mesh.length < 8 ? (
            <button
              type="button"
              aria-label="Add point"
              onClick={() => {
                setMesh([...d.mesh, { x: 50, y: 50, color: point?.color ?? "#FFFFFF", radius: 25 }], "add");
                setActiveMeshPoint(d.mesh.length);
              }}
              className="grid size-7 place-items-center rounded-full border border-dashed border-[color:var(--tint-25)] text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]"
            >
              +
            </button>
          ) : null}
        </div>
      </div>
      {point ? (
        <>
          <ColorControl key={`c-${index}`} name={`Point ${index + 1}`} hex={point.color} onValueChange={(v) => patchPoint({ color: v.hex }, "color")} />
          <SliderControl name="Point size" min={4} max={90} step={1} unit="%" value={point.radius} onValueChange={(v) => patchPoint({ radius: v }, "radius")} />
          {d.mesh.length > 1 ? (
            <ActionsControl
              name="Point"
              showLabel={false}
              actions={[{ value: "remove", label: `Remove point ${index + 1}` }]}
              onAction={() => {
                updateDesign(frame.id, { mesh: d.mesh.filter((_, i) => i !== index) });
                setActiveMeshPoint(Math.max(0, index - 1));
              }}
            />
          ) : null}
        </>
      ) : null}
      <ColorControl name="Base" hex={d.meshBase} onValueChange={(v) => updateDesign(frame.id, { meshBase: v.hex }, { coalesce: `${frame.id}:meshBase` })} />
      <SliderControl name="Blob size" min={25} max={300} step={1} unit="%" value={d.blend} onValueChange={(v) => updateDesign(frame.id, { blend: v }, { coalesce: `${frame.id}:blend` })} />
      <SliderControl name="Warp" min={0} max={100} step={1} unit="%" value={d.warp} onValueChange={(v) => updateDesign(frame.id, { warp: v }, { coalesce: `${frame.id}:warp` })} />
    </>
  );
}

function FrostSection({ frame }: { frame: FrameNode }) {
  const f = frame.design.frost ?? defaultFrost;
  const { updateDesign } = useEditor.getState();
  const set = (patch: Partial<FrostSettings>, key = Object.keys(patch).join(",")) =>
    updateDesign(frame.id, { frost: { ...f, ...patch } }, { coalesce: `${frame.id}:frost:${key}` });

  return (
    <PanelSection title="Frost" description="Turns any gradient into a soft, frosted sidebar-style wash: blurred, with a tint that fades from top to bottom.">
      <SwitchControl name="Frosted" checked={f.show} onCheckedChange={(v) => updateDesign(frame.id, { frost: { ...f, show: v } })} />
      {f.show ? (
        <>
          <SliderControl name="Blur" min={0} max={20} step={0.1} value={f.blur} onValueChange={(v) => set({ blur: v })} />
          <ColorControl name="Veil" hex={f.tint} onValueChange={(v) => set({ tint: v.hex }, "tint")} />
          <SliderControl name="Veil at top" min={0} max={100} step={1} unit="%" value={f.top} onValueChange={(v) => set({ top: v })} />
          <SliderControl name="Veil at bottom" min={0} max={100} step={1} unit="%" value={f.bottom} onValueChange={(v) => set({ bottom: v })} />
        </>
      ) : null}
    </PanelSection>
  );
}

const glassLayouts: Record<string, Partial<GlassSettings>> = {
  "left-sidebar": { x: 10, y: 14, width: 21.5, height: 72 },
  "right-sidebar": { x: 68.5, y: 14, width: 21.5, height: 72 },
  window: { x: 10, y: 14, width: 80, height: 72 },
  card: { x: 25, y: 30, width: 50, height: 40 },
};

function GlassSection({ frame }: { frame: FrameNode }) {
  const g = frame.design.glass ?? defaultGlass;
  const { updateDesign } = useEditor.getState();
  const set = (patch: Partial<GlassSettings>, key = Object.keys(patch).join(",")) =>
    updateDesign(frame.id, { glass: { ...g, ...patch } }, { coalesce: `${frame.id}:glass:${key}` });
  const [collapsed, setCollapsed] = React.useState(!g.show);

  return (
    <PanelSection
      title="Glass panel"
      description="Optional: composite a frosted window or card on top, for mockups."
      collapsible
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
    >
      <SwitchControl name="Show glass panel" checked={g.show} onCheckedChange={(v) => updateDesign(frame.id, { glass: { ...g, show: v } })} />
      {g.show ? (
        <>
          <SegmentedControl
            name="Layout"
            value={Object.entries(glassLayouts).find(([, l]) => l.x === g.x && l.y === g.y && l.width === g.width && l.height === g.height)?.[0] ?? ""}
            options={[
              { label: "Left", value: "left-sidebar" },
              { label: "Right", value: "right-sidebar" },
              { label: "Window", value: "window" },
              { label: "Card", value: "card" },
            ]}
            onValueChange={(v) => updateDesign(frame.id, { glass: { ...g, ...glassLayouts[v] } })}
          />
          <SliderControl name="X" min={0} max={95} step={0.5} unit="%" value={g.x} onValueChange={(v) => set({ x: v })} />
          <SliderControl name="Y" min={0} max={95} step={0.5} unit="%" value={g.y} onValueChange={(v) => set({ y: v })} />
          <SliderControl name="Width" min={4} max={100} step={0.5} unit="%" value={g.width} onValueChange={(v) => set({ width: v })} />
          <SliderControl name="Height" min={4} max={100} step={0.5} unit="%" value={g.height} onValueChange={(v) => set({ height: v })} />
          <SliderControl name="Corner radius" min={0} max={10} step={0.1} value={g.radius} onValueChange={(v) => set({ radius: v })} />
          <SliderControl name="Blur" min={0} max={12} step={0.1} value={g.blur} onValueChange={(v) => set({ blur: v })} />
          <ColorControl name="Tint" hex={g.tint} onValueChange={(v) => set({ tint: v.hex }, "tint")} />
          <SliderControl name="Tint at top" min={0} max={100} step={1} unit="%" value={g.tintTop} onValueChange={(v) => set({ tintTop: v })} />
          <SliderControl name="Tint at bottom" min={0} max={100} step={1} unit="%" value={g.tintBottom} onValueChange={(v) => set({ tintBottom: v })} />
          <SliderControl name="Edge highlight" min={0} max={100} step={1} unit="%" value={g.edge} onValueChange={(v) => set({ edge: v })} />
        </>
      ) : null}
    </PanelSection>
  );
}

function EmptyProperties() {
  const addFrame = useEditor((s) => s.addFrame);
  return (
    <Panel title="Design" className="max-h-full w-[312px] max-w-full" defaultCollapsed={isCompactScreen()}>
      <PanelSection title="Nothing selected">
        <p className="m-0 text-xs-plus leading-relaxed text-[color:var(--muted-foreground)]">
          Select a frame to tune its gradient, press <Kbd>F</Kbd> to draw a new one, or paste an image (<Kbd>⌘V</Kbd>) to pull the
          gradient out of it.
        </p>
        <ActionsControl
          name="Start"
          showLabel={false}
          buttonColumns={1}
          actions={[{ value: "new", label: "New horizon frame" }]}
          onAction={() => addFrame()}
        />
      </PanelSection>
    </Panel>
  );
}

const isCompactScreen = () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-[color:var(--tint-10)] bg-[color:var(--tint-5)] px-1 py-px font-sans text-2xs text-[color:var(--foreground)]">{children}</kbd>
  );
}

export function PropertiesPanel() {
  const node = useSelectedNode();
  return (
    <div className="pointer-events-none absolute top-[62px] right-3 bottom-[72px] left-3 flex flex-col items-end md:bottom-3 md:left-auto" data-testid="properties">
      {node?.kind === "frame" ? (
        <FrameProperties key={node.id} frame={node} />
      ) : node?.kind === "image" ? (
        <ImageInspector key={node.id} image={node as ImageNode} />
      ) : (
        <EmptyProperties />
      )}
    </div>
  );
}
