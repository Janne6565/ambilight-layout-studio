import { useCallback, useState } from "react";

const LIMIT = 100;
/** Changes with the same tag within this time count as one step. */
const MERGE_MS = 900;

export interface HistoryState<T> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
  readonly tag: string | null;
  readonly time: number;
}

export const startHistory = <T>(present: T): HistoryState<T> => ({ past: [], present, future: [], tag: null, time: 0 });

/** Tags starting with "drag" merge without a time limit, because one drag is one step. */
export function pushHistory<T>(state: HistoryState<T>, next: T, tag: string | null, now: number): HistoryState<T> {
  if (Object.is(state.present, next)) return state;
  const merge = tag !== null && tag === state.tag && (tag.startsWith("drag") || now - state.time < MERGE_MS);
  const past = merge ? state.past : [...state.past.slice(1 - LIMIT), state.present];
  return { past, present: next, future: [], tag, time: now };
}

export function undoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) return state;
  const present = state.past[state.past.length - 1] as T;
  return { past: state.past.slice(0, -1), present, future: [state.present, ...state.future], tag: null, time: 0 };
}

export function redoHistory<T>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) return state;
  const present = state.future[0] as T;
  return { past: [...state.past, state.present], present, future: state.future.slice(1), tag: null, time: 0 };
}

export interface History<T> {
  readonly value: T;
  /** Records a change. Changes with the same tag in quick succession become one undo step. */
  readonly commit: (next: T, tag?: string) => void;
  /** Starts over without a way back. */
  readonly reset: (next: T) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export function useHistory<T>(initial: () => T): History<T> {
  const [state, setState] = useState(() => startHistory(initial()));
  const commit = useCallback((next: T, tag?: string) => {
    const now = Date.now();
    setState((current) => pushHistory(current, next, tag ?? null, now));
  }, []);
  const reset = useCallback((next: T) => setState(startHistory(next)), []);
  const undo = useCallback(() => setState(undoHistory), []);
  const redo = useCallback(() => setState(redoHistory), []);
  const canUndo = state.past.length > 0;
  const canRedo = state.future.length > 0;
  return { value: state.present, commit, reset, undo, redo, canUndo, canRedo };
}
