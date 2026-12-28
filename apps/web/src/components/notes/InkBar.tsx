"use client";

export type InkPick = { color: string; rgb: string; scale: number };
export const PENS = ["fountain", "ball", "gel", "fine", "pencil"];

type InkBarProps = { tools: string[]; active: string; onPick: (id: string, pick: InkPick) => void };

/** Manual ink controls are retired until the unified editor is designed. */
export function InkBar(_props: InkBarProps) {
  return null;
}
