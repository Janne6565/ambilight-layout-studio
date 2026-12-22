import { formatNumber, leds, newId, plural, uniqueName } from "./format";
import { clamp, edgeLength, isHorizontal, type Point, pointAt, SIDE_TEXT, STRIP_DISTANCE } from "./geometry";
import type { CheckLevel, Output, Ratio, Screen, Segment, Setup, Side } from "./types";

const DEFAULT_DENSITY = 24;
const DEFAULT_COUNT = { horizontal: 48, vertical: 47 } as const;
/** Shorter overlaps are rounding, not a mistake. */
const OVERLAP_TOLERANCE = 0.5;

export const RATIOS: Readonly<Record<Exclude<Ratio, "free">, number>> = {
  "16:9": 16 / 9,
  "21:9": 21 / 9,
  "4:3": 4 / 3,
};

export const defaultScreen = (): Screen => ({ width: (140 * 16) / 9, height: 140, ratio: "16:9" });
export const diagonal = (screen: Screen) => Math.hypot(screen.width, screen.height);

/** LEDs of a segment that exist and therefore get an index. */
export const presentCount = (segment: Segment) => segment.count - segment.missing.length;

/** Segments in data order: output by output, and within an output in list order. */
export const wiredSegments = (setup: Setup): Segment[] =>
  setup.outputs.flatMap((output) => setup.segments.filter((segment) => segment.outputId === output.id));

export const totalLeds = (setup: Setup) =>
  wiredSegments(setup).reduce((sum, segment) => sum + presentCount(segment), 0);

export interface OutputRow {
  readonly output: Output;
  readonly number: number;
  readonly segments: readonly Segment[];
  readonly count: number;
  readonly from: number;
  readonly to: number;
}

export function outputRows(setup: Setup): OutputRow[] {
  let from = 0;
  return setup.outputs.map((output, index) => {
    const segments = setup.segments.filter((segment) => segment.outputId === output.id);
    const count = segments.reduce((sum, segment) => sum + presentCount(segment), 0);
    const row = { output, number: index + 1, segments, count, from, to: from + count - 1 };
    from += count;
    return row;
  });
}

/** Applies a change and recomputes whichever of count, density and length is the computed one. */
export function updateSegment(segment: Segment, patch: Partial<Segment>): Segment {
  const next = { ...segment, ...patch };
  if (next.computed === "length") next.length = (next.count / next.density) * 100;
  if (next.computed === "density") next.density = (next.count / next.length) * 100;
  if (next.computed === "count") next.count = Math.max(1, Math.round((next.length * next.density) / 100));
  next.missing = next.missing.filter((k) => k < next.count);
  next.off = next.off.filter((k) => k < next.count);
  return next;
}

/** Like updateSegment, but a new length grows or shrinks to both ends. */
export function resizeCentered(segment: Segment, patch: Partial<Segment>): Segment {
  const next = updateSegment(segment, patch);
  return { ...next, position: segment.position + (segment.length - next.length) / 2 };
}

export function createSegment(
  screen: Screen,
  side: Side,
  options: { id?: string; name?: string; count?: number; outputId?: string | null } = {},
): Segment {
  const count = options.count ?? (isHorizontal(side) ? DEFAULT_COUNT.horizontal : DEFAULT_COUNT.vertical);
  const length = (count / DEFAULT_DENSITY) * 100;
  return {
    id: options.id ?? newId("s"),
    name: options.name ?? SIDE_TEXT[side].name,
    side,
    count,
    density: DEFAULT_DENSITY,
    length,
    computed: "length",
    position: (edgeLength(screen, side) - length) / 2,
    reversed: side === "bottom" || side === "left",
    outputId: options.outputId ?? null,
    missing: [],
    off: [],
  };
}

export type TemplateKind = "u" | "frame" | "sides" | "bottom" | "empty";

const TEMPLATE_SIDES: Readonly<Record<TemplateKind, readonly Side[]>> = {
  u: ["bottom", "left", "right"],
  frame: ["bottom", "left", "top", "right"],
  sides: ["left", "right"],
  bottom: ["bottom"],
  empty: [],
};

export function createFromTemplate(kind: TemplateKind, name: string, screen: Screen): Setup {
  const twoOutputs = kind === "u" || kind === "frame";
  const outputs: Output[] = [{ id: "o1", gpio: 16, reversed: false }];
  if (twoOutputs) outputs.push({ id: "o2", gpio: 17, reversed: true });
  return {
    id: newId("a"),
    name,
    screen,
    outputs,
    segments: TEMPLATE_SIDES[kind].map((side) =>
      createSegment(screen, side, { outputId: twoOutputs && side === "right" ? "o2" : "o1" }),
    ),
    updatedAt: new Date().toISOString(),
  };
}

/** Changes the screen size and keeps every segment centred the way it was. */
export function resizeScreen(setup: Setup, screen: Screen): Setup {
  const segments = setup.segments.map((segment) => ({
    ...segment,
    position: segment.position + (edgeLength(screen, segment.side) - edgeLength(setup.screen, segment.side)) / 2,
  }));
  return { ...setup, screen, segments };
}

/** Adds a segment, into the largest gap if the side already has one. */
export function addSegment(setup: Setup, side: Side): { setup: Setup; segment: Segment } {
  const edge = edgeLength(setup.screen, side);
  const neighbours = setup.segments.filter((s) => s.side === side).sort((a, b) => a.position - b.position);
  const name = uniqueName(
    SIDE_TEXT[side].name,
    setup.segments.map((s) => s.name),
  );
  const onlyOutput = setup.outputs.length === 1 ? setup.outputs[0] : undefined;
  let segment = createSegment(setup.screen, side, { name, outputId: onlyOutput?.id ?? null });

  if (neighbours.length > 0) {
    let end = 0;
    let gap = { start: 0, size: 0 };
    for (const { position, length } of [...neighbours, { position: edge, length: 0 }]) {
      if (position - end > gap.size) gap = { start: end, size: position - end };
      end = Math.max(end, position + length);
    }
    const count = clamp(Math.floor((gap.size * DEFAULT_DENSITY) / 100), 1, segment.count);
    segment = updateSegment(segment, { count });
    segment = { ...segment, position: gap.start + (gap.size - segment.length) / 2 };
  }
  return { setup: { ...setup, segments: [...setup.segments, segment] }, segment };
}

export function duplicateSegment(setup: Setup, segment: Segment): { setup: Setup; segment: Segment } {
  const names = setup.segments.map((s) => s.name);
  const copy = {
    ...segment,
    id: newId("s"),
    name: uniqueName(`${segment.name} Kopie`, names),
    position: segment.position + segment.length + 2,
  };
  const segments = setup.segments.flatMap((s) => (s.id === segment.id ? [s, copy] : [s]));
  return { setup: { ...setup, segments }, segment: copy };
}

/** Splits a segment before its `at`-th LED. */
export function splitSegment(setup: Setup, segment: Segment, at: number): Setup {
  const step = segment.length / segment.count;
  const names = setup.segments.map((s) => s.name);
  const first: Segment = {
    ...segment,
    name: uniqueName(`${segment.name} A`, names),
    count: at,
    length: at * step,
    missing: segment.missing.filter((k) => k < at),
    off: segment.off.filter((k) => k < at),
  };
  const second: Segment = {
    ...segment,
    id: newId("s"),
    name: uniqueName(`${segment.name} B`, names),
    count: segment.count - at,
    length: (segment.count - at) * step,
    position: segment.position + at * step,
    missing: segment.missing.filter((k) => k >= at).map((k) => k - at),
    off: segment.off.filter((k) => k >= at).map((k) => k - at),
  };
  const parts = segment.reversed ? [second, first] : [first, second];
  return { ...setup, segments: setup.segments.flatMap((s) => (s.id === segment.id ? parts : [s])) };
}

/** Puts a segment on an output, before another segment or at the end. */
export function moveSegment(setup: Setup, id: string, outputId: string | null, beforeId?: string): Setup {
  const segment = setup.segments.find((s) => s.id === id);
  if (!segment || id === beforeId) return setup;
  const segments = setup.segments.filter((s) => s.id !== id);
  const target = beforeId ? segments.findIndex((s) => s.id === beforeId) : segments.length;
  segments.splice(target, 0, { ...segment, outputId });
  return { ...setup, segments };
}

/** Swaps a segment with its neighbour on the same output. */
export function shiftSegment(setup: Setup, id: string, direction: -1 | 1): Setup {
  const segment = setup.segments.find((s) => s.id === id);
  if (!segment) return setup;
  const group = setup.segments.filter((s) => s.outputId === segment.outputId);
  const neighbour = group[group.indexOf(segment) + direction];
  if (!neighbour) return setup;
  const segments = setup.segments.map((s) => (s === segment ? neighbour : s === neighbour ? segment : s));
  return { ...setup, segments };
}

export interface SetupLed extends Point {
  readonly segmentId: string;
  readonly side: Side;
  readonly k: number;
  readonly missing: boolean;
  readonly off: boolean;
  /** Position in the data signal, or null if the LED gets none. */
  readonly index: number | null;
}

/** Every LED of the setup, wired segments first and in data order. */
export function setupLeds(setup: Setup): SetupLed[] {
  let index = 0;
  const wired = wiredSegments(setup);
  return [...wired, ...setup.segments.filter((s) => !s.outputId)].flatMap((segment) => {
    const order = Array.from({ length: segment.count }, (_, k) => k);
    if (segment.reversed) order.reverse();
    return order.map((k) => {
      const along = segment.position + ((k + 0.5) * segment.length) / segment.count;
      const missing = segment.missing.includes(k);
      return {
        ...pointAt(setup.screen, segment.side, along, STRIP_DISTANCE),
        segmentId: segment.id,
        side: segment.side,
        k,
        missing,
        off: segment.off.includes(k),
        index: segment.outputId && !missing ? index++ : null,
      };
    });
  });
}

export interface Overlap {
  readonly first: Segment;
  readonly second: Segment;
  readonly from: number;
  readonly to: number;
}

export function findOverlaps(setup: Setup): Overlap[] {
  return setup.segments.flatMap((first, index) =>
    setup.segments.slice(index + 1).flatMap((second) => {
      if (first.side !== second.side) return [];
      const from = Math.max(first.position, second.position);
      const to = Math.min(first.position + first.length, second.position + second.length);
      return to - from > OVERLAP_TOLERANCE ? [{ first, second, from, to }] : [];
    }),
  );
}

export interface SetupCheck {
  readonly level: CheckLevel;
  readonly text: string;
  readonly action?: { readonly label: string; readonly segmentId?: string; readonly tab: "segments" | "wiring" };
}

export function checkSetup(setup: Setup): SetupCheck[] {
  const checks: SetupCheck[] = [];
  if (setup.segments.length === 0) {
    checks.push({ level: "error", text: "Der Aufbau enthält noch kein Segment." });
    return checks;
  }
  for (const { first, second, from, to } of findOverlaps(setup)) {
    checks.push({
      level: "error",
      text: `„${first.name}“ und „${second.name}“ überlappen sich um ${formatNumber(to - from)} cm.`,
      action: { label: "Segment zeigen", segmentId: second.id, tab: "segments" },
    });
  }
  for (const segment of setup.segments.filter((s) => !s.outputId)) {
    checks.push({
      level: "error",
      text: `„${segment.name}“ hat keinen Ausgang und bekommt kein Signal.`,
      action: { label: "Ausgang zuordnen", segmentId: segment.id, tab: "wiring" },
    });
  }
  const pins = setup.outputs.map((output) => output.gpio);
  const duplicate = pins.find((pin, index) => pins.indexOf(pin) !== index);
  if (duplicate !== undefined) {
    checks.push({
      level: "error",
      text: `GPIO ${duplicate} ist zweimal vergeben.`,
      action: { label: "Verkabelung öffnen", tab: "wiring" },
    });
  }
  for (const segment of setup.segments) {
    const edge = edgeLength(setup.screen, segment.side);
    if (segment.position + segment.length < 0 || segment.position > edge) {
      checks.push({
        level: "warning",
        text: `„${segment.name}“ liegt vollständig neben der Leinwand.`,
        action: { label: "Segment zeigen", segmentId: segment.id, tab: "segments" },
      });
    }
  }
  const rows = outputRows(setup);
  for (const row of rows.filter((r) => r.count === 0)) {
    checks.push({ level: "info", text: `Ausgang ${row.number} ist nicht belegt.` });
  }
  const missing = setup.segments.reduce((sum, s) => sum + s.missing.length, 0);
  const off = setup.segments.reduce((sum, s) => sum + s.off.length, 0);
  if (missing > 0) {
    checks.push({ level: "info", text: `Nicht vorhanden und nicht mitgezählt: ${leds(missing)}.` });
  }
  if (off > 0) checks.push({ level: "info", text: `Dauerhaft aus, aber mitgezählt: ${leds(off)}.` });
  if (!checks.some((check) => check.level === "error")) {
    const used = plural(rows.filter((r) => r.count > 0).length, "Ausgang", "Ausgängen");
    checks.unshift({ level: "ok", text: `${leds(totalLeds(setup))} an ${used}, keine Überlappung.` });
  }
  return checks;
}
