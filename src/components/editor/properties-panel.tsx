"use client";

import * as React from "react";
import { toast } from "sonner";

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
import { resolveStops } from "@/lib/gradient/render";
import { designToCssSnippet, designToTokens } from "@/lib/gradient/css";
import { ExportSection } from "./export-section";
import { ImageInspector } from "./image-inspector";

const coalesceKey = (meta: ControlChangeMeta | undefined, fallback: string) =>
  meta?.history === "merge" ? meta.historyGroup ?? fallback : fallback;

function PresetGrid({ onPick }: { onPick: (design: GradientDesign) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5" data-testid="presets">
      {presets.map((preset) => {
        const d = preset.design;
        const css =
          d.mode === "horizon"
            ? `linear-gradient(180deg, ${resolveStops(d.sky, d).map((s) => `${s.color} ${s.t * d.horizon}%`).join(", ")}, ${resolveStops(d.ground, d)
                .map((s) => `${s.color} ${d.horizon + s.t * (100 - d.horizon)}%`)
                .join(", ")})`
            : `linear-gradient(${d.gradientType === "linear" ? d.angle : 180}deg, ${resolveStops(d.stops, d).map((s) => s.color).join(", ")})`;
        return (
          <button
            key={preset.id}
            type="button"
            title={preset.name}
            onClick={() => onPick(structuredClone(d))}
            className="group flex flex-col gap-1 rounded-md p-1 text-left hover:bg-white/5"
          >
            <span className="block h-11 w-full rounded-[5px] ring-1 ring-white/10 transition-transform duration-150 group-active:scale-[0.97]" style={{ background: css }} />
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
  const [labelsCollapsed, setLabelsCollapsed] = React.useState(false);

  const sizeValue = `${frame.width}x${frame.height}`;
  const sizeOptions = [
    ...(sizePresets.some((p) => p.value === sizeValue) ? [] : [{ label: `Custom · ${frame.width}×${frame.height}`, value: sizeValue }]),
    ...sizePresets.map((p) => ({ label: `${p.label} · ${p.value.replace("x", "×")}`, value: p.value })),
  ];

  const isFree = d.mode !== "horizon";
  const hasCenter = isFree && d.gradientType !== "linear";

  return (
    <Panel
      title={frame.name}
      className="max-h-[calc(100dvh-1.5rem)] w-[312px]"
      onResetControls={() => updateDesign(frame.id, { ...structuredClone(defaultDesign), labels: d.labels })}
      contentTransitionSuppressionKey={frame.id}
    >
      <PanelSection title="Gradient" description="Create one gradient, then adjust its values live.">
        <SegmentedControl
          name="Mode"
          value={d.mode}
          options={[
            { label: "Horizon", value: "horizon" },
            { label: "Repeating", value: "repeating" },
            { label: "Free", value: "free" },
          ]}
          onValueChange={(mode) => updateDesign(frame.id, { mode: mode as GradientDesign["mode"] })}
        />
        {d.mode === "horizon" ? (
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

      <PanelSection title="Presets">
        <PresetGrid onPick={(design) => updateDesign(frame.id, { ...design, labels: d.labels })} />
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

      <PanelSection title="Labels" collapsible collapsed={labelsCollapsed} onCollapsedChange={setLabelsCollapsed}>
        <SwitchControl name="Show labels" checked={d.labels.show} onCheckedChange={(v) => set({ labels: { ...d.labels, show: v } })} />
        {d.labels.show ? (
          <>
            <TextInputControl
              inputsPerRow={2}
              inputs={[
                { name: "City", value: d.labels.city, onValueChange: (v) => set({ labels: { ...d.labels, city: v } }, "labels.city") },
                { name: "Time", value: d.labels.time, onValueChange: (v) => set({ labels: { ...d.labels, time: v } }, "labels.time") },
              ]}
            />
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

function EmptyProperties() {
  const addFrame = useEditor((s) => s.addFrame);
  return (
    <Panel title="Design" className="w-[312px]">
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

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-white/10 bg-white/5 px-1 py-px font-sans text-2xs text-[color:var(--foreground)]">{children}</kbd>
  );
}

export function PropertiesPanel() {
  const node = useSelectedNode();
  return (
    <div className="pointer-events-none absolute top-3 right-3 bottom-3 flex flex-col items-end" data-testid="properties">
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
