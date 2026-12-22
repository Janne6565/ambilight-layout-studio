import { newId } from "./format";
import { clamp, edgeLength, isHorizontal, SIDE_TEXT } from "./geometry";
import { createLayout, ledKey } from "./layout";
import { defaultSampling } from "./sampling";
import { totalLeds, wiredSegments } from "./setup";
import { type Layout, type Sampling, type Segment, type Setup, SIDES, type Side, type Zone } from "./types";

/** Price for changing the side between two neighbouring LEDs. */
const SWITCH_COST = 0.15;
const EDGE_WEIGHT = 8;
const SHAPE_WEIGHT = 6;
const TOUCHES_EDGE = 1e-3;
const SAME_ZONE = 2e-4;

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

const alongRange = (side: Side, zone: Zone): [number, number] =>
  isHorizontal(side) ? [zone.hmin, zone.hmax] : [zone.vmin, zone.vmax];
const acrossRange = (side: Side, zone: Zone): [number, number] =>
  isHorizontal(side) ? [zone.vmin, zone.vmax] : [zone.hmin, zone.hmax];
const center = (side: Side, zone: Zone) => {
  const [low, high] = alongRange(side, zone);
  return (low + high) / 2;
};

function edgeDistance(side: Side, zone: Zone): number {
  const [low, high] = acrossRange(side, zone);
  return Math.abs(side === "bottom" || side === "right" ? 1 - high : low);
}

/**
 * Finds the side each LED sits on. A corner zone touches two edges, so single zones are ambiguous. The
 * cheapest path along the whole strip (Viterbi) is not: it stays on a side while the depth stays the same.
 */
export function detectSides(zones: readonly Zone[]): Side[] {
  const [first] = zones;
  if (!first) return [];
  let costs = SIDES.map((side) => edgeDistance(side, first) * EDGE_WEIGHT);
  const history: number[][] = [];
  zones.slice(1).forEach((zone, i) => {
    const previous = zones[i] ?? zone;
    const from: number[] = [];
    costs = SIDES.map((side, to) => {
      const [low, high] = acrossRange(side, zone);
      const [previousLow, previousHigh] = acrossRange(side, previous);
      const stay = SHAPE_WEIGHT * (Math.abs(low - previousLow) + Math.abs(high - previousHigh));
      const options = costs.map((cost, index) => cost + (index === to ? stay : SWITCH_COST));
      const best = Math.min(...options);
      from.push(options.indexOf(best));
      return best + edgeDistance(side, zone) * EDGE_WEIGHT;
    });
    history.push(from);
  });
  let state = costs.indexOf(Math.min(...costs));
  const path = [state];
  for (const from of history.reverse()) {
    state = from[state] ?? state;
    path.push(state);
  }
  return path.reverse().map((index) => SIDES[index] ?? "bottom");
}

interface Run {
  readonly side: Side;
  /** From the left or upper end. */
  readonly zones: readonly Zone[];
  readonly reversed: boolean;
}

function findRuns(zones: readonly Zone[]): Run[] {
  const sides = detectSides(zones);
  const groups: { side: Side; zones: Zone[] }[] = [];
  zones.forEach((zone, index) => {
    const side = sides[index] ?? "bottom";
    const last = groups.at(-1);
    if (last?.side === side) last.zones.push(zone);
    else groups.push({ side, zones: [zone] });
  });
  return groups.map((group) => {
    const [first] = group.zones;
    const last = group.zones.at(-1);
    const reversed = Boolean(first && last && center(group.side, last) < center(group.side, first));
    return { side: group.side, reversed, zones: reversed ? [...group.zones].reverse() : group.zones };
  });
}

/** Guesses the generator settings behind a run, so that changing them starts from something similar. */
function detectSampling(side: Side, zones: readonly Zone[]): Sampling {
  const base = defaultSampling(side);
  const percent = (value: number, max: number) => clamp(Math.round(value * 1000) / 10, 1, max);
  const depth = median(zones.map((zone) => acrossRange(side, zone)[1] - acrossRange(side, zone)[0]));
  const size = median(zones.map((zone) => alongRange(side, zone)[1] - alongRange(side, zone)[0]));
  const lows = zones.map((zone) => alongRange(side, zone)[0]);
  const distinct = lows.filter((low, i) => i === 0 || Math.abs(low - (lows[i - 1] ?? low)) > SAME_ZONE).length;
  if (distinct <= zones.length / 2) {
    return { ...base, mode: "zones", zoneNumber: clamp(distinct, 1, 24), depth: percent(depth, 50) };
  }
  if (size > 1.3 * stepOf(side, zones).step) {
    return { ...base, mode: "vibe", vibeWidth: percent(size, 80), vibeDepth: percent(depth, 60) };
  }
  return { ...base, mode: "precise", depth: percent(depth, 50) };
}

/** Straight line through the centres of all LEDs that are not pushed against a picture edge. */
function stepOf(side: Side, zones: readonly Zone[]): { step: number; start: number } {
  const inner = zones.flatMap((zone, k) => {
    const [low, high] = alongRange(side, zone);
    return low > TOUCHES_EDGE && high < 1 - TOUCHES_EDGE ? [{ k, at: center(side, zone) }] : [];
  });
  const [first] = inner;
  const last = inner.at(-1);
  if (!first || !last || last.k === first.k || last.at <= first.at) {
    const low = Math.min(...zones.map((zone) => alongRange(side, zone)[0]));
    const high = Math.max(...zones.map((zone) => alongRange(side, zone)[1]));
    return { step: Math.max(high - low, 0.01) / zones.length, start: low };
  }
  const step = (last.at - first.at) / (last.k - first.k);
  return { step, start: first.at - (first.k + 0.5) * step };
}

export interface ImportedLayout {
  readonly setup: Setup;
  readonly layout: Layout;
}

/** Puts the zones on the LEDs of an existing setup. The counts have to match. */
export function importIntoSetup(setup: Setup, zones: readonly Zone[], name: string): Layout | null {
  if (totalLeds(setup) !== zones.length) return null;
  const layout = createLayout(setup, name);
  const imported: Record<string, Zone> = {};
  const sampling = { ...layout.sampling };
  let index = 0;
  for (const segment of wiredSegments(setup)) {
    const own: Zone[] = [];
    for (let n = 0; n < segment.count; n++) {
      const k = segment.reversed ? segment.count - 1 - n : n;
      const zone = segment.missing.includes(k) ? undefined : zones[index++];
      if (!zone) continue;
      imported[ledKey(segment.id, k)] = zone;
      own.push(zone);
    }
    if (segment.reversed) own.reverse();
    if (own.length > 0) sampling[segment.id] = detectSampling(segment.side, own);
  }
  return { ...layout, sampling, imported };
}

/** True if the zones lie on the same sides and run the same way as the setup's segments. */
export function matchesSetup(setup: Setup, zones: readonly Zone[]): boolean {
  if (totalLeds(setup) !== zones.length) return false;
  const expected = wiredSegments(setup).flatMap((segment) =>
    Array<Side>(segment.count - segment.missing.length).fill(segment.side),
  );
  const sides = detectSides(zones);
  const wrong = sides.filter((side, index) => side !== expected[index]).length;
  if (wrong > zones.length * 0.02) return false;
  let from = 0;
  return wiredSegments(setup).every((segment) => {
    const own = zones.slice(from, from + segment.count - segment.missing.length);
    from += own.length;
    const [first] = own;
    const last = own.at(-1);
    if (!first || !last) return true;
    const direction = center(segment.side, last) - center(segment.side, first);
    return Math.abs(direction) < SAME_ZONE || direction < 0 === segment.reversed;
  });
}

/** Builds a setup from the zones alone. Lengths are estimates based on the given screen. */
export function importAsNewSetup(template: Setup, zones: readonly Zone[], name: string): ImportedLayout {
  const { screen } = template;
  const names = new Map<Side, number>();
  const segments = findRuns(zones).map((run): Segment => {
    const count = run.zones.length;
    const { step, start } = stepOf(run.side, run.zones);
    const edge = edgeLength(screen, run.side);
    const length = step * count * edge;
    const number = (names.get(run.side) ?? 0) + 1;
    names.set(run.side, number);
    return {
      id: newId("s"),
      name: number === 1 ? SIDE_TEXT[run.side].name : `${SIDE_TEXT[run.side].name} ${number}`,
      side: run.side,
      count,
      length,
      density: (count / length) * 100,
      computed: "density",
      position: start * edge,
      reversed: run.reversed,
      outputId: "o1",
      missing: [],
      off: [],
    };
  });
  const setup: Setup = {
    id: newId("a"),
    name: `Aufbau zu ${name}`,
    screen,
    outputs: [{ id: "o1", gpio: 16, reversed: false }],
    segments,
    updatedAt: new Date().toISOString(),
  };
  const layout = importIntoSetup(setup, zones, name);
  return { setup, layout: layout ?? createLayout(setup, name) };
}
