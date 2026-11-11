"use client";

import * as React from "react";
import {
  CursorIcon,
  HandIcon,
  HashIcon,
  ImageSquareIcon,
  ShuffleIcon,
  SparkleIcon,
  CopyIcon,
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
} from "@phosphor-icons/react";

import { cn } from "@/toolcraft/ui/lib/utils";
import { useEditor, type Tool } from "@/store/editor";
import { Hint } from "./hint";

function ToolButton({
  label,
  description,
  keys,
  active,
  disabled,
  disabledHint,
  onClick,
  children,
}: {
  label: string;
  description?: string;
  keys?: string[];
  active?: boolean;
  disabled?: boolean;
  /** Shown instead of the description while the tool is unavailable. */
  disabledHint?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Hint label={label} description={disabled && disabledHint ? disabledHint : description} keys={keys}>
      {/* aria-disabled (not disabled) so the tooltip still explains why it's unavailable. */}
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        aria-disabled={disabled || undefined}
        onClick={() => !disabled && onClick()}
        className={cn(
          "grid size-8 place-items-center rounded-md text-[color:var(--foreground)] transition-colors duration-100 [&_svg]:size-[18px]",
          "hover:bg-[color:var(--tint-8)] aria-disabled:cursor-default aria-disabled:opacity-35 aria-disabled:hover:bg-transparent",
          active && "bg-[color:var(--accent)] text-white hover:bg-[color:var(--accent)]",
        )}
      >
        {children}
      </button>
    </Hint>
  );
}

const Divider = () => <div className="mx-1 h-5 w-px bg-[color:var(--tint-12)]" />;

export function Toolbar({ onImportImage }: { onImportImage: () => void }) {
  const tool = useEditor((s) => s.tool);
  const selectedId = useEditor((s) => s.selectedId);
  const selectedKind = useEditor((s) => s.doc.nodes.find((n) => n.id === s.selectedId)?.kind);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const { setTool, randomize, variations, duplicate, undo, redo } = useEditor.getState();
  const frameSelected = selectedKind === "frame" && selectedId;

  const tools: { id: Tool; label: string; description: string; keys: string[]; icon: React.ReactNode }[] = [
    { id: "move", label: "Move", description: "Select, drag and resize frames. Alt-drag to duplicate.", keys: ["V"], icon: <CursorIcon weight="fill" /> },
    { id: "hand", label: "Hand", description: "Pan the canvas. Hold Space for a quick pan.", keys: ["H"], icon: <HandIcon /> },
    { id: "frame", label: "Frame", description: "Drag to draw a frame, or click for a default one.", keys: ["F"], icon: <HashIcon /> },
  ];

  return (
    <div
      className="toolcraft-panel-surface floating-popup-surface pointer-events-auto absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border p-1 shadow-2xl"
      data-testid="toolbar"
      role="toolbar"
      aria-label="Tools"
    >
      {tools.map((t) => (
        <ToolButton key={t.id} label={t.label} description={t.description} keys={t.keys} active={tool === t.id} onClick={() => setTool(t.id)}>
          {t.icon}
        </ToolButton>
      ))}
      <ToolButton label="Image to gradient" description="Place an image and get its gradient. You can also paste (⌘V) or drop one." keys={["⇧", "⌘", "K"]} onClick={onImportImage}>
        <ImageSquareIcon />
      </ToolButton>
      <Divider />
      <ToolButton label="Randomize colors" description="New colors for every stop." keys={["R"]} disabled={!frameSelected} disabledHint="Select a frame first." onClick={() => selectedId && randomize(selectedId)}>
        <ShuffleIcon />
      </ToolButton>
      <ToolButton label="4 variations" description="Adds four close variations below the frame." keys={["⇧", "R"]} disabled={!frameSelected} disabledHint="Select a frame first." onClick={() => selectedId && variations(selectedId)}>
        <SparkleIcon />
      </ToolButton>
      <ToolButton label="Duplicate" keys={["⌘", "D"]} disabled={!selectedId} disabledHint="Select a frame or image first." onClick={() => selectedId && duplicate(selectedId)}>
        <CopyIcon />
      </ToolButton>
      <Divider />
      <ToolButton label="Undo" keys={["⌘", "Z"]} disabled={!canUndo} disabledHint="Nothing to undo yet." onClick={undo}>
        <ArrowUUpLeftIcon />
      </ToolButton>
      <ToolButton label="Redo" keys={["⇧", "⌘", "Z"]} disabled={!canRedo} disabledHint="Nothing to redo." onClick={redo}>
        <ArrowUUpRightIcon />
      </ToolButton>
    </div>
  );
}
