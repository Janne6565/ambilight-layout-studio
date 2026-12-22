import { useMemo, useState } from "react";
import { useStudio } from "@/app/StudioProvider";
import { useToast } from "@/app/Toast";
import { addSegment, checkSetup, resizeCentered, setupLeds, updateSegment } from "@/domain/setup";
import type { Segment, Setup, Side } from "@/domain/types";
import { useWled } from "@/features/device/useWled";
import type { Run } from "@/features/shared/StripParts";

export type SetupTab = "segments" | "wiring";

function useViewOptions() {
  const [snap, setSnap] = useState(true);
  const [dimensions, setDimensions] = useState(true);
  const [flow, setFlow] = useState(true);
  const [numbers, setNumbers] = useState(true);
  return { snap, setSnap, dimensions, setDimensions, flow, setFlow, numbers, setNumbers };
}

export function useSetupLogic() {
  const studio = useStudio();
  const toast = useToast();
  const wled = useWled();
  const { setupDraft } = studio;
  const draft = setupDraft.value;
  const view = useViewOptions();
  const [tab, setTab] = useState<SetupTab>("segments");
  const [segmentId, setSegmentId] = useState<string | null>(draft.segments[0]?.id ?? null);
  const [marked, setMarked] = useState<readonly number[]>([]);

  const segment = draft.segments.find((s) => s.id === segmentId) ?? null;
  const leds = useMemo(() => setupLeds(draft), [draft]);
  const checks = useMemo(() => checkSetup(draft), [draft]);
  const runs = useMemo(() => {
    const names = new Map(draft.segments.map((s) => [s.id, s.name]));
    const result: Run[] = [];
    for (const led of leds) {
      if (led.index === null) continue;
      const last = result.at(-1);
      if (last?.key === led.segmentId) result[result.length - 1] = { ...last, last: led, to: led.index };
      else {
        const { segmentId: key, side, index } = led;
        result.push({ key, name: names.get(key) ?? "", side, first: led, last: led, from: index, to: index });
      }
    }
    return result;
  }, [draft, leds]);

  const commit = (next: Setup, tag?: string) => setupDraft.commit(next, tag);
  const pick = (id: string | null) => {
    setSegmentId(id);
    setMarked([]);
  };
  const changeSegment = (id: string, patch: Partial<Segment>, tag?: string) =>
    commit({ ...draft, segments: draft.segments.map((s) => (s.id === id ? updateSegment(s, patch) : s)) }, tag);
  const resize = (id: string, patch: Partial<Segment>) =>
    commit({ ...draft, segments: draft.segments.map((s) => (s.id === id ? resizeCentered(s, patch) : s)) });
  const add = (side: Side) => {
    const result = addSegment(draft, side);
    commit(result.setup);
    pick(result.segment.id);
  };
  const showTab = (next: SetupTab, id?: string) => {
    setTab(next);
    if (id) pick(id);
  };

  return {
    ...studio,
    toast,
    wled,
    draft,
    view,
    tab,
    showTab,
    segment,
    leds,
    runs,
    checks,
    marked: marked.filter((k) => segment && k < segment.count),
    setMarked,
    commit,
    pick,
    changeSegment,
    resize,
    add,
  };
}

export type SetupEditor = ReturnType<typeof useSetupLogic>;
