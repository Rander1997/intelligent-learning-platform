"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Two-finger tap = undo, three-finger tap = redo. Stylus contacts and resting palms are ignored. */
export function useTapGestures(target: RefObject<HTMLElement | null>, undo: () => void, redo: () => void, isWriting: () => boolean) {
  const actions = useRef({ undo, redo, isWriting });
  actions.current = { undo, redo, isWriting };

  useEffect(() => {
    let startedAt = 0;
    let fingers = 0;
    let valid = true;
    const origins = new Map<number, { x: number; y: number }>();
    const inside = (node: EventTarget | null) => node instanceof Node && Boolean(target.current?.contains(node));

    const start = (event: TouchEvent) => {
      if (event.touches.length === event.changedTouches.length) {
        startedAt = event.timeStamp; fingers = 0; valid = true; origins.clear();
      }
      for (const touch of Array.from(event.changedTouches)) {
        if ((touch as Touch & { touchType?: string }).touchType === "stylus" || !inside(touch.target) || actions.current.isWriting()) valid = false;
        origins.set(touch.identifier, { x: touch.clientX, y: touch.clientY });
      }
      fingers = Math.max(fingers, event.touches.length);
    };
    const move = (event: TouchEvent) => {
      for (const touch of Array.from(event.changedTouches)) {
        const origin = origins.get(touch.identifier);
        if (origin && Math.hypot(touch.clientX - origin.x, touch.clientY - origin.y) > 12) valid = false;
      }
    };
    const end = (event: TouchEvent) => {
      if (event.touches.length || !valid || event.timeStamp - startedAt > 300) return;
      if (fingers === 2) actions.current.undo();
      else if (fingers === 3) actions.current.redo();
    };
    const cancel = () => { valid = false; };

    const options = { passive: true } as const;
    document.addEventListener("touchstart", start, options);
    document.addEventListener("touchmove", move, options);
    document.addEventListener("touchend", end, options);
    document.addEventListener("touchcancel", cancel, options);
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", cancel);
    };
  }, [target]);
}
