/// <reference lib="webworker" />
import { renderDesign } from "./render";
import type { GradientDesign } from "./types";

type Request = { id: number; design: GradientDesign; width: number; height: number };

self.onmessage = (event: MessageEvent<Request>) => {
  const { id, design, width, height } = event.data;
  try {
    const image = renderDesign(design, width, height);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, image }, [image.data.buffer]);
  } catch (error) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, error: String(error) });
  }
};
