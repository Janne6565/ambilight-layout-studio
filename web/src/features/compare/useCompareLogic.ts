import { type PointerEvent, useMemo, useState } from "react";
import { useStudio } from "@/app/StudioProvider";
import { coverage } from "@/domain/checks";
import { countDifferences } from "@/domain/exchange";
import { formatNumber } from "@/domain/format";
import { compileLayout, modeText } from "@/domain/layout";
import type { Layout, Setup } from "@/domain/types";
import { averageColor, type Picture } from "@/features/editor/picture";
import { runsOf } from "@/features/editor/useEditorLogic";
import { usePicture } from "@/features/editor/usePicture";
import { svgPoint } from "@/features/shared/StripParts";

/** Distance in cm within which the pointer finds an LED. */
const REACH = 9;

function useSide(setup: Setup, layout: Layout, picture: Picture | null) {
  const leds = useMemo(() => compileLayout(setup, layout), [setup, layout]);
  const colors = useMemo(() => picture && leds.map((led) => averageColor(picture, led)), [leds, picture]);
  const figures = useMemo(
    () => ({
      mode: modeText(setup, layout),
      covered: `${formatNumber(coverage(leds) * 100)} %`,
      off: leds.filter((led) => led.disabled).length,
    }),
    [setup, layout, leds],
  );
  return { layout, leds, colors, figures };
}

export function useCompareLogic() {
  const { setup, layoutDraft, layouts: stored } = useStudio();
  const open = layoutDraft.value;
  // The open layout takes part with its unsaved changes.
  const layouts = stored.map((item) => (item.id === open.id ? open : item));
  const [idA, setA] = useState(open.id);
  const [idB, setB] = useState(layouts.find((item) => item.id !== open.id)?.id ?? open.id);
  const [overlay, setOverlay] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const picture = usePicture(setup.screen.width / setup.screen.height);
  const find = (id: string) => layouts.find((item) => item.id === id) ?? open;
  const a = useSide(setup, find(idA), picture.picture);
  const b = useSide(setup, find(idB), picture.picture);
  const runs = useMemo(() => runsOf(a.leds), [a.leds]);
  const different = useMemo(() => countDifferences(a.leds, b.leds), [a.leds, b.leds]);

  const hover = (event: PointerEvent<SVGSVGElement>) => {
    const { x, y } = svgPoint(event.currentTarget, event);
    const distances = a.leds.map((led) => ({ index: led.index, distance: Math.hypot(led.x - x, led.y - y) }));
    const near = distances.filter((led) => led.distance < REACH).sort((m, n) => m.distance - n.distance);
    setHovered(near[0]?.index ?? null);
  };
  return {
    screen: setup.screen,
    layouts,
    a,
    b,
    setA,
    setB,
    overlay,
    setOverlay,
    picture,
    runs,
    different,
    hovered,
    hover,
    leave: () => setHovered(null),
  };
}

export type Compare = ReturnType<typeof useCompareLogic>;
export type CompareSide = Compare["a"];
