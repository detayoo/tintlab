"use client";

import * as React from "react";
import { HashIcon, ImageIcon, TrashIcon } from "@phosphor-icons/react";

import { PanelSurface } from "@/toolcraft/ui";
import { cn } from "@/toolcraft/ui/lib/utils";
import { useEditor } from "@/store/editor";
import { site } from "@/lib/site";
import { Hint } from "./hint";
import { resolveStops } from "@/lib/gradient/render";
import type { CanvasNode } from "@/lib/gradient/types";

function Swatch({ node }: { node: CanvasNode }) {
  if (node.kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={node.src} alt="" className="size-4 shrink-0 rounded-[3px] object-cover" />
    );
  }
  const d = node.design;
  const stops = d.mode === "horizon" ? [...resolveStops(d.sky, d), ...resolveStops(d.ground, d)] : resolveStops(d.stops, d);
  return (
    <span
      className="size-4 shrink-0 rounded-[3px] ring-1 ring-[color:var(--tint-10)]"
      style={{ background: `linear-gradient(180deg, ${stops.map((s) => s.color).join(", ")})` }}
    />
  );
}

export function LayersPanel() {
  const nodes = useEditor((s) => s.doc.nodes);
  const selectedId = useEditor((s) => s.selectedId);
  const { select, removeNode, updateNode, requestFit } = useEditor.getState();
  const [editing, setEditing] = React.useState<string | null>(null);

  return (
    <PanelSurface className="pointer-events-auto absolute top-3 bottom-3 left-3 hidden w-60 flex-col overflow-hidden rounded-lg md:flex">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
        <span
          aria-hidden
          className="size-5 rounded-[5px]"
          style={{ background: "linear-gradient(180deg,#7856AF 0%,#D97F6E 46%,#7CCBC2 46%,#52B536 100%)" }}
        />
        <div className="min-w-0">
          <p className="m-0 truncate text-xs-plus font-semibold">Tint Lab</p>
          <p className="m-0 truncate text-2xs text-[color:var(--muted-foreground)]">Drafts · auto-saved</p>
        </div>
      </div>
      <div className="flex h-9 shrink-0 items-center justify-between px-3">
        <p className="m-0 text-2xs font-medium tracking-wide text-[color:var(--muted-foreground)] uppercase">Layers</p>
        <Hint label="Fit everything in view" keys={["⇧", "1"]} side="bottom">
        <button
          type="button"
          onClick={requestFit}
          className="rounded px-1.5 py-0.5 text-2xs text-[color:var(--muted-foreground)] hover:bg-[color:var(--tint-5)] hover:text-[color:var(--foreground)]"
        >
          Fit all
        </button>
        </Hint>
      </div>
      <ul className="m-0 min-h-0 flex-1 list-none overflow-y-auto px-1.5 pb-3" aria-label="Layers">
        {[...nodes].reverse().map((node) => {
          const active = node.id === selectedId;
          return (
            <li key={node.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => select(node.id)}
                onDoubleClick={() => setEditing(node.id)}
                onKeyDown={(e) => e.key === "Enter" && select(node.id)}
                className={cn(
                  "group flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-xs-plus outline-none",
                  active ? "bg-[color:color-mix(in_oklab,var(--accent)_28%,transparent)]" : "hover:bg-[color:var(--tint-5)]",
                )}
              >
                <span className="text-[color:var(--muted-foreground)] [&_svg]:size-3.5">
                  {node.kind === "frame" ? <HashIcon /> : <ImageIcon />}
                </span>
                <Swatch node={node} />
                {editing === node.id ? (
                  <input
                    autoFocus
                    defaultValue={node.name}
                    className="min-w-0 flex-1 rounded-sm bg-[color:var(--muted)] px-1 outline-none"
                    onClick={(e) => e.stopPropagation()}
                    onBlur={(e) => {
                      updateNode(node.id, { name: e.currentTarget.value.trim() || node.name });
                      setEditing(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setEditing(null);
                      e.stopPropagation();
                    }}
                  />
                ) : (
                  <span className="min-w-0 flex-1 truncate">{node.name}</span>
                )}
                <button
                  type="button"
                  aria-label={`Delete ${node.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeNode(node.id);
                  }}
                  className="hidden size-6 place-items-center rounded text-[color:var(--muted-foreground)] group-hover:grid hover:bg-[color:var(--tint-10)] hover:text-[color:var(--foreground)] [&_svg]:size-3.5"
                >
                  <TrashIcon />
                </button>
              </div>
            </li>
          );
        })}
        {nodes.length === 0 ? (
          <li className="px-2 py-6 text-center text-2xs text-[color:var(--muted-foreground)]">
            Press F to draw a frame, or paste an image.
          </li>
        ) : null}
      </ul>
      <div className="flex shrink-0 flex-col gap-1.5 border-t px-3 py-2.5 text-2xs leading-relaxed text-[color:var(--muted-foreground)]">
        <p className="m-0">Paste (⌘V) or drop any image to pull its gradient.</p>
        <a
          href={site.author.url}
          target="_blank"
          rel="author noopener"
          className="w-fit text-[color:var(--muted-foreground)] underline decoration-[color:var(--tint-25)] underline-offset-2 hover:text-[color:var(--foreground)]"
        >
          Made by {site.author.name} ↗
        </a>
      </div>
    </PanelSurface>
  );
}
