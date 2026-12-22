import type { Color } from "./picture";

export interface LiveColors {
  /** What HyperHDR reads for each LED, in data order. */
  readonly colors: readonly Color[] | null;
  readonly problem: string | null;
}

const EMPTY: LiveColors = { colors: null, problem: null };

/** Turns HyperHDR's flat list of channel values into colours. */
export function toColors(values: readonly number[]): Color[] {
  const colors: Color[] = [];
  for (let i = 0; i + 2 < values.length; i += 3) {
    colors.push([values[i] ?? 0, values[i + 1] ?? 0, values[i + 2] ?? 0]);
  }
  return colors;
}

/**
 * Holds the current colours outside of React, because they change ten times a second and only the LEDs
 * should be drawn again for that.
 */
export function createLiveColors() {
  let current = EMPTY;
  const listeners = new Set<() => void>();
  const set = (next: LiveColors) => {
    current = next;
    for (const listener of listeners) listener();
  };
  return {
    get: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    clear: () => set(EMPTY),
    /** Follows the stream until the returned function is called. The last colours stay. */
    connect: () => {
      const source = new EventSource("/api/hyperhdr/colors");
      source.onmessage = (event: MessageEvent<string>) =>
        set({ colors: toColors(JSON.parse(event.data) as number[]), problem: null });
      source.addEventListener("problem", (event: MessageEvent<string>) =>
        set({ colors: null, problem: JSON.parse(event.data) as string }),
      );
      // The browser reconnects on its own after an interruption, but not after a rejected request.
      source.onerror = () => {
        if (source.readyState !== EventSource.CLOSED) return;
        set({ colors: null, problem: "Die LED-Farben lassen sich nicht laden. Lade die Seite neu." });
      };
      return () => source.close();
    },
  };
}

export type LiveColorStore = ReturnType<typeof createLiveColors>;
