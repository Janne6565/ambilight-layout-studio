import { useEffect, useState, useSyncExternalStore } from "react";
import { createLiveColors } from "./liveColors";
import type { Color } from "./picture";
import type { Editor } from "./useEditorLogic";

export type ColorSource = "device" | "computed";

/** Follows HyperHDR's LED colours while `active` and the tab is visible. */
export function useLiveColors(active: boolean, paused: boolean) {
  const [store] = useState(createLiveColors);
  const [source, setSource] = useState<ColorSource>("device");
  const wanted = active && source === "device";
  useEffect(() => {
    if (!wanted || paused) return;
    let stop: (() => void) | null = null;
    const update = () => {
      if (document.hidden) {
        stop?.();
        stop = null;
      } else stop ??= store.connect();
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      stop?.();
    };
  }, [store, wanted, paused]);
  useEffect(() => {
    if (!wanted) store.clear();
  }, [store, wanted]);
  return { store, wanted, source, setSource };
}

export interface ShownColors {
  /** What the LEDs show. */
  readonly colors: readonly Color[] | null;
  /** True if these are HyperHDR's colours and not computed ones. */
  readonly fromDevice: boolean;
  readonly problem: string | null;
}

/** Decides which colours the LEDs show. Only components that draw LEDs should use this. */
export function useShownColors(editor: Editor): ShownColors {
  const { liveColors, device, leds } = editor;
  const live = useSyncExternalStore(liveColors.store.subscribe, liveColors.store.get);
  const computed = { colors: editor.colors, fromDevice: false, problem: live.problem };
  if (!liveColors.wanted || !live.colors) return computed;
  // HyperHDR may append unused LEDs, so the running layout decides whether the counts agree.
  const count = device.running?.length ?? live.colors.length;
  if (count !== leds.length || live.colors.length < leds.length) {
    const problem = `HyperHDR läuft mit ${count} LEDs, dieses Layout hat ${leds.length}. Die Farben sind berechnet.`;
    return { ...computed, problem };
  }
  return { colors: live.colors, fromDevice: true, problem: null };
}
