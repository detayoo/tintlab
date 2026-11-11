/// <reference lib="webworker" />
import { renderDesign } from "./render";
import type { GradientDesign } from "./types";

type Job = { key: string; seq: number; design: GradientDesign; width: number; height: number; grainScale: number };

// Latest-wins queue per frame: rapid slider drags never pile up stale renders.
const pending = new Map<string, Job>();
let scheduled = false;

function pump() {
  scheduled = false;
  const next = pending.entries().next();
  if (next.done) return;
  const [key, job] = next.value;
  pending.delete(key);
  const image = renderDesign(job.design, job.width, job.height, { grainScale: job.grainScale });
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ key, seq: job.seq, image }, [image.data.buffer]);
  if (pending.size && !scheduled) {
    scheduled = true;
    setTimeout(pump, 0);
  }
}

self.onmessage = (event: MessageEvent<Job>) => {
  pending.set(event.data.key, event.data);
  if (!scheduled) {
    scheduled = true;
    setTimeout(pump, 0);
  }
};
