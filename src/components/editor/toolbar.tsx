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

import { Tooltip, TooltipContent, TooltipTrigger } from "@/toolcraft/ui";
import { cn } from "@/toolcraft/ui/lib/utils";
import { useEditor, type Tool } from "@/store/editor";

function ToolButton({
  label,
  shortcut,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            aria-pressed={active}
            disabled={disabled}
            onClick={onClick}
            className={cn(
              "grid size-8 place-items-center rounded-md text-[color:var(--foreground)] transition-colors duration-100 [&_svg]:size-[18px]",
              "hover:bg-[color:color-mix(in_oklab,var(--foreground)_8%,transparent)] disabled:opacity-35 disabled:hover:bg-transparent",
              active && "bg-[color:var(--accent)] text-white hover:bg-[color:var(--accent)]",
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={10}>
        <span>{label}</span>
        {shortcut ? <span className="ml-2 opacity-50">{shortcut}</span> : null}
      </TooltipContent>
    </Tooltip>
  );
}

const Divider = () => <div className="mx-1 h-5 w-px bg-[color:color-mix(in_oklab,var(--foreground)_12%,transparent)]" />;

export function Toolbar({ onImportImage }: { onImportImage: () => void }) {
  const tool = useEditor((s) => s.tool);
  const selectedId = useEditor((s) => s.selectedId);
  const selectedKind = useEditor((s) => s.doc.nodes.find((n) => n.id === s.selectedId)?.kind);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const { setTool, randomize, variations, duplicate, undo, redo } = useEditor.getState();
  const frameSelected = selectedKind === "frame" && selectedId;

  const tools: { id: Tool; label: string; shortcut: string; icon: React.ReactNode }[] = [
    { id: "move", label: "Move", shortcut: "V", icon: <CursorIcon weight="fill" /> },
    { id: "hand", label: "Hand tool", shortcut: "H", icon: <HandIcon /> },
    { id: "frame", label: "Frame", shortcut: "F", icon: <HashIcon /> },
  ];

  return (
    <div
      className="toolcraft-panel-surface floating-popup-surface pointer-events-auto absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border p-1 shadow-2xl"
      data-testid="toolbar"
      role="toolbar"
      aria-label="Tools"
    >
      {tools.map((t) => (
        <ToolButton key={t.id} label={t.label} shortcut={t.shortcut} active={tool === t.id} onClick={() => setTool(t.id)}>
          {t.icon}
        </ToolButton>
      ))}
      <ToolButton label="Place image to extract gradient" shortcut="⇧⌘K" onClick={onImportImage}>
        <ImageSquareIcon />
      </ToolButton>
      <Divider />
      <ToolButton label="Randomize colors" shortcut="R" disabled={!frameSelected} onClick={() => selectedId && randomize(selectedId)}>
        <ShuffleIcon />
      </ToolButton>
      <ToolButton label="Generate 4 variations" shortcut="⇧R" disabled={!frameSelected} onClick={() => selectedId && variations(selectedId)}>
        <SparkleIcon />
      </ToolButton>
      <ToolButton label="Duplicate" shortcut="⌘D" disabled={!selectedId} onClick={() => selectedId && duplicate(selectedId)}>
        <CopyIcon />
      </ToolButton>
      <Divider />
      <ToolButton label="Undo" shortcut="⌘Z" disabled={!canUndo} onClick={undo}>
        <ArrowUUpLeftIcon />
      </ToolButton>
      <ToolButton label="Redo" shortcut="⇧⌘Z" disabled={!canRedo} onClick={redo}>
        <ArrowUUpRightIcon />
      </ToolButton>
    </div>
  );
}
