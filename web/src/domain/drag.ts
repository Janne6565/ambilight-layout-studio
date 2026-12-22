import { clamp, edgeLength } from "./geometry";
import { updateSegment } from "./setup";
import type { Segment, Setup } from "./types";

/** Edges, centre and neighbours attract within this distance in cm. */
const SNAP_DISTANCE = 2.5;
const MIN_LENGTH = 2;

interface Snapped {
  readonly position: number;
  /** Where the guide line goes, or null if nothing attracted. */
  readonly guide: number | null;
}

function snapPoints(setup: Setup, segment: Segment): number[] {
  const others = setup.segments.filter((s) => s.side === segment.side && s.id !== segment.id);
  return [0, edgeLength(setup.screen, segment.side), ...others.flatMap((s) => [s.position, s.position + s.length])];
}

function nearest(candidates: readonly { shift: number; guide: number }[]) {
  const [best] = [...candidates].sort((a, b) => Math.abs(a.shift) - Math.abs(b.shift));
  return best && Math.abs(best.shift) < SNAP_DISTANCE ? best : null;
}

/** Position of a segment that is dragged to `position`. */
export function snapPosition(setup: Setup, segment: Segment, position: number): Snapped {
  const { length } = segment;
  const center = edgeLength(setup.screen, segment.side) / 2;
  const best = nearest([
    ...snapPoints(setup, segment).flatMap((guide) => [
      { guide, shift: guide - position },
      { guide, shift: guide - position - length },
    ]),
    { guide: center, shift: center - position - length / 2 },
  ]);
  return { position: position + (best?.shift ?? 0), guide: best?.guide ?? null };
}

/** Moves one end of a segment while the other one stays where it is. */
export function resizeSegment(
  setup: Setup,
  segment: Segment,
  end: "start" | "end",
  at: number,
  snap: boolean,
): { segment: Segment; guide: number | null } {
  const best = snap ? nearest(snapPoints(setup, segment).map((guide) => ({ guide, shift: guide - at }))) : null;
  const target = at + (best?.shift ?? 0);
  const fixed = end === "start" ? segment.position + segment.length : segment.position;
  const length = Math.max(MIN_LENGTH, end === "start" ? fixed - target : target - fixed);
  // The length of a strip that is cut to whole LEDs follows from their number.
  const patch =
    segment.computed === "length"
      ? { count: clamp(Math.round((length * segment.density) / 100), 1, 5000) }
      : { length };
  const next = updateSegment(segment, patch);
  return { segment: end === "start" ? { ...next, position: fixed - next.length } : next, guide: best?.guide ?? null };
}
