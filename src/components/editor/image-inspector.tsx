"use client";

import * as React from "react";
import { toast } from "sonner";

import { ActionsControl, Panel, PanelSection, SelectControl, SliderControl } from "@/toolcraft/ui";
import { useEditor } from "@/store/editor";
import { extractGradient, loadImageData, type ExtractionResult } from "@/lib/gradient/extract";
import { designToCss } from "@/lib/gradient/css";
import { defaultDesign, type FrameNode, type GradientDesign, type ImageNode } from "@/lib/gradient/types";

const cache = new Map<string, Promise<ImageData>>();
const imageDataFor = (src: string) => {
  let p = cache.get(src);
  if (!p) {
    p = loadImageData(src);
    cache.set(src, p);
  }
  return p;
};

export async function runExtraction(image: ImageNode, maxStops: number): Promise<ExtractionResult> {
  return extractGradient(await imageDataFor(image.src), maxStops);
}

export function designFromExtraction(result: ExtractionResult): GradientDesign {
  const design: GradientDesign = {
    ...structuredClone(defaultDesign),
    ...result.design,
    labels: { ...defaultDesign.labels, show: false },
  };
  // Horizon mode is hidden: express a detected horizon as one standalone gradient with a hard stop.
  if (design.mode === "horizon") return horizonAsLinear(design);
  return design;
}

function horizonAsLinear(design: GradientDesign): GradientDesign {
  const hy = design.horizon / 100;
  const at = (t: number) => `${Math.round(t * 1000) / 10}%`;
  const pos = (p: string) => Number.parseFloat(p) / 100 || 0;
  const stops = [
    ...design.sky.map((s) => ({ ...s, position: at(pos(s.position) * hy) })),
    ...design.ground.map((s) => ({ ...s, position: at(hy + pos(s.position) * (1 - hy)) })),
  ];
  return { ...design, mode: "free", gradientType: "linear", angle: 180, stops };
}

/** Creates (or refreshes) the gradient frame linked to an image. */
export async function createFrameFromImage(image: ImageNode, maxStops = image.extraction?.maxStops ?? 5) {
  const result = await runExtraction(image, maxStops);
  const { addFrame, updateNode } = useEditor.getState();
  updateNode(image.id, { extraction: { model: result.model, confidence: result.confidence, maxStops } });
  const id = addFrame({
    name: `Gradient from ${image.name}`,
    x: image.x + image.width + 80,
    y: image.y,
    width: image.width,
    height: image.height,
    design: designFromExtraction(result),
    sourceImageId: image.id,
  });
  return { id, result };
}

export function ImageInspector({ image }: { image: ImageNode }) {
  const nodes = useEditor((s) => s.doc.nodes);
  const { updateNode, updateDesign, select } = useEditor.getState();
  const [result, setResult] = React.useState<ExtractionResult | null>(null);
  const [maxStops, setMaxStops] = React.useState(image.extraction?.maxStops ?? 5);
  const frames = nodes.filter((n): n is FrameNode => n.kind === "frame");
  const linked = frames.filter((f) => f.sourceImageId === image.id);
  const [target, setTarget] = React.useState<string>(linked[0]?.id ?? "new");

  const syncedStops = React.useRef(maxStops);

  React.useEffect(() => {
    let cancelled = false;
    const shouldSync = syncedStops.current !== maxStops;
    syncedStops.current = maxStops;
    runExtraction(image, maxStops)
      .then((r) => {
        if (cancelled) return;
        setResult(r);
        // Keep linked frames in sync while tuning the stop count (not on first open).
        if (!shouldSync) return;
        for (const f of useEditor.getState().doc.nodes) {
          if (f.kind === "frame" && f.sourceImageId === image.id) {
            updateDesign(f.id, { ...r.design }, { coalesce: `extract:${image.id}` });
          }
        }
      })
      .catch(() => !cancelled && toast.error("Couldn't read that image."));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image.src, maxStops]);

  const previewCss = result ? designToCss(designFromExtraction(result)) : undefined;

  return (
    <Panel title={image.name} className="max-h-full w-[312px] max-w-full" contentTransitionSuppressionKey={image.id}>
      <PanelSection title="Extracted gradient" description="Fitted in OKLab across linear, radial, angular and horizon models — the closest match wins.">
        <div className="flex flex-col gap-2" data-testid="extraction">
          <div className="grid grid-cols-2 gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.src} alt="Source" className="aspect-[4/5] w-full rounded-md object-cover ring-1 ring-[color:var(--tint-10)]" />
            <div className="checkerboard aspect-[4/5] w-full overflow-hidden rounded-md ring-1 ring-[color:var(--tint-10)]">
              <div className="size-full" style={{ background: previewCss }} />
            </div>
          </div>
          <div className="flex items-center justify-between text-2xs text-[color:var(--muted-foreground)]">
            <span>{result ? result.model : "Analyzing…"}</span>
            {result ? <span className="tabular-nums">{Math.round(result.confidence * 100)}% match</span> : null}
          </div>
        </div>
        <SliderControl
          name="Max stops"
          min={2}
          max={8}
          step={1}
          variant="discrete"
          value={maxStops}
          onValueChange={(v) => {
            setMaxStops(v);
            updateNode(image.id, { extraction: { model: result?.model ?? "", confidence: result?.confidence ?? 0, maxStops: v } }, { coalesce: `stops:${image.id}` });
          }}
        />
        <SelectControl
          name="Send to"
          value={target}
          options={[{ label: "New frame next to image", value: "new" }, ...frames.map((f) => ({ label: f.name, value: f.id }))]}
          onValueChange={setTarget}
        />
        <ActionsControl
          name="Apply"
          showLabel={false}
          buttonColumns={1}
          actions={[{ value: "apply", label: target === "new" ? "Create gradient frame" : "Apply to frame" }]}
          onAction={async () => {
            if (!result) return;
            if (target === "new") {
              const { id } = await createFrameFromImage(image, maxStops);
              select(id);
            } else {
              updateDesign(target, { ...result.design });
              updateNode(target, { sourceImageId: image.id } as Partial<FrameNode>);
              select(target);
            }
            toast.success("Gradient applied", { description: result.model });
          }}
        />
      </PanelSection>
    </Panel>
  );
}
