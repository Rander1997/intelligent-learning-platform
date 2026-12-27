"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type HistoryState<T> = {
  key: string;
  present: T;
  past: T[];
  future: T[];
  pending: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  skipNext: boolean;
};

export type EditHistory<T> = {
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
};

/**
 * Groups rapid state changes into one edit (for example, a full pointer drag),
 * while keeping undo/redo scoped to the active page or document.
 */
export function useEditHistory<T>(
  key: string,
  value: T,
  restore: (snapshot: T) => void,
  enabled: boolean,
  limit = 100,
  groupingDelay = 450,
): EditHistory<T> {
  const historyRef = useRef<HistoryState<T> | null>(null);
  const restoreRef = useRef(restore);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  restoreRef.current = restore;

  const syncAvailability = useCallback(() => {
    const state = historyRef.current;
    setCanUndo(Boolean(state?.past.length));
    setCanRedo(Boolean(state?.future.length));
  }, []);

  useEffect(() => {
    if (!enabled) {
      const current = historyRef.current;
      if (current) {
        if (current.timer) clearTimeout(current.timer);
        historyRef.current = null;
        setCanUndo(false);
        setCanRedo(false);
      }
      return;
    }
    const current = historyRef.current;
    if (!current || current.key !== key) {
      if (current?.timer) clearTimeout(current.timer);
      historyRef.current = {
        key,
        present: value,
        past: [],
        future: [],
        pending: false,
        timer: null,
        skipNext: false,
      };
      setCanUndo(false);
      setCanRedo(false);
      return;
    }

    if (current.skipNext) {
      current.skipNext = false;
      current.present = value;
      syncAvailability();
      return;
    }

    if (Object.is(current.present, value)) return;

    if (!current.pending) {
      current.past.push(current.present);
      if (current.past.length > limit) current.past.splice(0, current.past.length - limit);
    }
    current.present = value;
    current.future = [];
    current.pending = true;
    if (current.timer) clearTimeout(current.timer);
    current.timer = setTimeout(() => {
      const latest = historyRef.current;
      if (latest?.key === key) {
        latest.pending = false;
        latest.timer = null;
        syncAvailability();
      }
    }, groupingDelay);
    syncAvailability();
  }, [key, value, enabled, limit, groupingDelay, syncAvailability]);

  const undo = useCallback(() => {
    const state = historyRef.current;
    if (!state) return;
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    state.pending = false;
    const target = state.past.pop();
    if (target === undefined) {
      syncAvailability();
      return;
    }
    state.future.push(state.present);
    state.present = target;
    state.skipNext = true;
    restoreRef.current(target);
    syncAvailability();
  }, [syncAvailability]);

  const redo = useCallback(() => {
    const state = historyRef.current;
    if (!state) return;
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
    state.pending = false;
    const target = state.future.pop();
    if (target === undefined) {
      syncAvailability();
      return;
    }
    state.past.push(state.present);
    if (state.past.length > limit) state.past.splice(0, state.past.length - limit);
    state.present = target;
    state.skipNext = true;
    restoreRef.current(target);
    syncAvailability();
  }, [limit, syncAvailability]);

  useEffect(() => () => {
    const state = historyRef.current;
    if (state?.timer) clearTimeout(state.timer);
  }, []);

  return { canUndo, canRedo, undo, redo };
}
