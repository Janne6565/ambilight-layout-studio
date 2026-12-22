import { useMemo, useState } from "react";
import { useStudio } from "@/app/StudioProvider";
import { useToast } from "@/app/Toast";
import { checkLayout, coverage } from "@/domain/checks";
import { newId, uniqueName } from "@/domain/format";
import { compileLayout } from "@/domain/layout";
import { setManualZones } from "@/domain/rebuild";
import type { Layout, Led, Zone } from "@/domain/types";
import { useDevice } from "@/features/device/useDevice";
import { useWled } from "@/features/device/useWled";
import type { Run } from "@/features/shared/StripParts";
import { averageColor } from "./picture";
import { useLiveColors } from "./useLiveColors";
import { usePicture } from "./usePicture";

export type NumberMode = "off" | "tens" | "all";

export function runsOf(leds: readonly Led[]): Run[] {
  const runs: Run[] = [];
  for (const led of leds) {
    const last = runs.at(-1);
    if (last?.key === led.segmentId) runs[runs.length - 1] = { ...last, last: led, to: led.index };
    else {
      const { segmentId: key, segmentName: name, side, index } = led;
      runs.push({ key, name, side, first: led, last: led, from: index, to: index });
    }
  }
  return runs;
}

function useViewOptions() {
  const [zones, setZones] = useState(true);
  const [flow, setFlow] = useState(true);
  const [glow, setGlow] = useState(true);
  const [numbers, setNumbers] = useState<NumberMode>("tens");
  const [multi, setMulti] = useState(false);
  const [dim, setDim] = useState(70);
  return { zones, setZones, flow, setFlow, glow, setGlow, numbers, setNumbers, multi, setMulti, dim, setDim };
}

export function useEditorLogic() {
  const studio = useStudio();
  const toast = useToast();
  const device = useDevice();
  const wled = useWled();
  const { setup, workspace, layoutDraft, layouts } = studio;
  const layout = layoutDraft.value;
  const view = useViewOptions();
  const picture = usePicture(setup.screen.width / setup.screen.height);
  const liveColors = useLiveColors(picture.source === "live", picture.live.paused);
  const [selected, setSelected] = useState<readonly number[]>([]);
  const [hovered, setHovered] = useState<number | null>(null);

  const leds = useMemo(() => compileLayout(setup, layout), [setup, layout]);
  const runs = useMemo(() => runsOf(leds), [leds]);
  const checks = useMemo(() => checkLayout(leds, wled.count, wled.differing === 0), [leds, wled.count, wled.differing]);
  const covered = useMemo(() => coverage(leds), [leds]);
  const colors = useMemo(() => {
    const image = picture.picture;
    return image && leds.map((led) => (led.disabled ? ([0, 0, 0] as const) : averageColor(image, led)));
  }, [leds, picture.picture]);
  const selection = selected.flatMap((index) => leds[index] ?? []);

  const select = (indices: readonly number[]) => setSelected([...new Set(indices)]);
  const step = (direction: -1 | 1) => {
    if (leds.length === 0) return;
    const current = selected.at(-1);
    const next = current === undefined ? (direction === 1 ? 0 : -1) : current + direction;
    select([(next + leds.length) % leds.length]);
  };
  const setZones = (zones: Readonly<Record<string, Zone>>, tag?: string) =>
    layoutDraft.commit(setManualZones(layout, zones), tag);

  const names = layouts.map((item) => item.name);
  const stamp = (item: Layout): Layout => ({ ...item, updatedAt: new Date().toISOString() });
  /** Opens another layout. Undo leads back, including unsaved changes. */
  const open = (item: Layout) => {
    layoutDraft.commit(item);
    setSelected([]);
  };
  const add = async (item: Layout, message: string) => {
    const next = stamp({ ...item, name: uniqueName(item.name, names) });
    if (await studio.save({ ...workspace, layouts: [...workspace.layouts, next] }, message)) open(next);
  };
  const save = async () => {
    const next = stamp(layout);
    const known = workspace.layouts.some((item) => item.id === next.id);
    // The open layout may have been deleted and then brought back with undo.
    const stored = known
      ? workspace.layouts.map((item) => (item.id === next.id ? next : item))
      : [...workspace.layouts, next];
    await studio.save({ ...workspace, layouts: stored }, "Im Studio gespeichert.");
  };
  const saveCopy = () => add({ ...layout, id: newId("l"), name: `${layout.name} Kopie` }, "Als Kopie gespeichert.");
  const remove = async (id: string) => {
    const rest = workspace.layouts.filter((item) => item.id !== id);
    const activeLayoutId = workspace.activeLayoutId === id ? null : workspace.activeLayoutId;
    const next = rest.find((item) => item.setupId === setup.id);
    if (!next || !(await studio.save({ ...workspace, layouts: rest, activeLayoutId }, "Layout gelöscht."))) return;
    if (layout.id === id) open(next);
  };
  const setWledCount = (wledCount: number | null) => void studio.save({ ...workspace, wledCount });

  return {
    ...studio,
    device,
    wled,
    layout,
    view,
    picture,
    leds,
    runs,
    checks,
    covered,
    colors,
    liveColors,
    selected,
    selection,
    hovered,
    setHovered,
    select,
    step,
    setZones,
    open,
    add,
    save,
    saveCopy,
    remove,
    setWledCount,
    toast,
  };
}

export type Editor = ReturnType<typeof useEditorLogic>;
