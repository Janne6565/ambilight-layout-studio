import { isEqual } from "@/lib/equal";
import { formatNumber, leds, newId, uniqueName } from "./format";
import { directionText, SIDE_TEXT } from "./geometry";
import { customZoneCount, segmentOfKey } from "./layout";
import { defaultSampling } from "./sampling";
import { outputRows, presentCount, totalLeds } from "./setup";
import type { Layout, Segment, Setup, Workspace, Zone, ZoneMap } from "./types";

/** What happens to a layout's own zones when the setup changes. */
export type RebuildChoice = "keep" | "recompute" | "copy";

export const REBUILD_TEXT: Readonly<Record<RebuildChoice, string>> = {
  keep: "Beibehalten",
  recompute: "Neu berechnen",
  copy: "Als Kopie sichern",
};

function filterZones(zones: ZoneMap, before: Setup, after: Setup): ZoneMap {
  return Object.fromEntries(
    Object.entries(zones).filter(([key]) => {
      const id = segmentOfKey(key);
      const old = before.segments.find((segment) => segment.id === id);
      const now = after.segments.find((segment) => segment.id === id);
      return old && now && old.side === now.side && old.count === now.count;
    }),
  );
}

/** Keeps zones of segments that still have the same side and count. Others no longer fit. */
export function keepZones(layout: Layout, before: Setup, after: Setup): { layout: Layout; lost: number } {
  const next = {
    ...layout,
    imported: filterZones(layout.imported, before, after),
    manual: filterZones(layout.manual, before, after),
  };
  return { layout: next, lost: customZoneCount(layout) - customZoneCount(next) };
}

function withSampling(layout: Layout, setup: Setup): Layout {
  const sampling = Object.fromEntries(
    setup.segments.map((segment) => {
      // A new segment follows the first segment that the layout already knows.
      const mode = Object.values(layout.sampling)[0]?.mode;
      return [segment.id, layout.sampling[segment.id] ?? defaultSampling(segment.side, mode)];
    }),
  );
  return { ...layout, sampling };
}

/** True if screen, segments or wiring differ. A new name alone does not touch any layout. */
export const geometryChanged = (before: Setup, after: Setup) =>
  !isEqual([before.screen, before.segments, before.outputs], [after.screen, after.segments, after.outputs]);
export const setupChanged = (before: Setup, after: Setup) =>
  before.name !== after.name || geometryChanged(before, after);

/** Stores a changed setup and brings its layouts along. */
export function applyRebuild(
  workspace: Workspace,
  after: Setup,
  choices: Readonly<Record<string, RebuildChoice>>,
  now = new Date().toISOString(),
): Workspace {
  const before = workspace.setups.find((setup) => setup.id === after.id);
  if (!before) return workspace;
  const saved = { ...after, updatedAt: now };
  const setups = workspace.setups.map((setup) => (setup.id === after.id ? saved : setup));
  if (!geometryChanged(before, after)) return { ...workspace, setups };

  const own = workspace.layouts.filter((layout) => layout.setupId === after.id);
  const choiceOf = (layout: Layout) => (customZoneCount(layout) > 0 ? (choices[layout.id] ?? "keep") : "recompute");
  const archived = own.filter((layout) => choiceOf(layout) === "copy");
  const layouts = workspace.layouts.map((layout) => {
    if (layout.setupId !== after.id) return layout;
    const next =
      choiceOf(layout) === "keep" ? keepZones(layout, before, after).layout : { ...layout, imported: {}, manual: {} };
    return { ...withSampling(next, saved), updatedAt: now };
  });
  if (archived.length > 0) {
    // A layout only makes sense together with its setup, so the old one is archived too.
    const names = workspace.setups.map((setup) => setup.name);
    const copy = { ...before, id: newId("a"), name: uniqueName(`${before.name} (vor Umbau)`, names) };
    setups.push(copy);
    layouts.push(...archived.map((layout) => ({ ...layout, id: newId("l"), setupId: copy.id })));
  }
  return { ...workspace, setups, layouts };
}

/** Copies a setup including its layouts. Segment ids stay, because the layouts refer to them. */
export function copySetup(workspace: Workspace, source: Setup): { workspace: Workspace; setup: Setup } {
  const names = workspace.setups.map((setup) => setup.name);
  const setup = {
    ...source,
    id: newId("a"),
    name: uniqueName(`${source.name} Kopie`, names),
    updatedAt: new Date().toISOString(),
  };
  const layouts = workspace.layouts
    .filter((layout) => layout.setupId === source.id)
    .map((layout) => ({ ...layout, id: newId("l"), setupId: setup.id }));
  return {
    setup,
    workspace: {
      ...workspace,
      setups: [...workspace.setups, setup],
      layouts: [...workspace.layouts, ...layouts],
      currentSetupId: setup.id,
    },
  };
}

export interface RebuildRow {
  readonly name: string;
  readonly before: string;
  readonly after: string;
}

const screenText = (setup: Setup) => `${formatNumber(setup.screen.width)} × ${formatNumber(setup.screen.height)} cm`;

function segmentText(segment: Segment): string {
  const parts = [
    SIDE_TEXT[segment.side].name,
    leds(presentCount(segment)),
    `${formatNumber(segment.length)} cm`,
    `ab ${formatNumber(segment.position)} cm`,
    directionText(segment.side, segment.reversed),
  ];
  if (segment.missing.length > 0) parts.push(`${segment.missing.length} fehlen`);
  if (segment.off.length > 0) parts.push(`${segment.off.length} dauerhaft aus`);
  return parts.join(", ");
}

const wiringText = (setup: Setup) =>
  outputRows(setup)
    .map((row) => {
      const names = row.segments.map((segment) => segment.name).join(" + ") || "frei";
      return `GPIO ${row.output.gpio}${row.output.reversed ? " umgekehrt" : ""}: ${names}`;
    })
    .join("; ");

export function describeChanges(before: Setup, after: Setup): RebuildRow[] {
  const rows: RebuildRow[] = [
    { name: "Name", before: before.name, after: after.name },
    { name: "LEDs gesamt", before: String(totalLeds(before)), after: String(totalLeds(after)) },
    { name: "Leinwand", before: screenText(before), after: screenText(after) },
  ];
  const ids = new Set([...before.segments, ...after.segments].map((segment) => segment.id));
  for (const id of ids) {
    const old = before.segments.find((segment) => segment.id === id);
    const now = after.segments.find((segment) => segment.id === id);
    rows.push({
      name: now?.name ?? old?.name ?? "",
      before: old ? segmentText(old) : "nicht vorhanden",
      after: now ? segmentText(now) : "entfernt",
    });
  }
  rows.push({ name: "Verkabelung", before: wiringText(before), after: wiringText(after) });
  return rows.filter((row) => row.before !== row.after);
}

/** Freezes the zones of some LEDs as hand-made ones. */
export function setManualZones(layout: Layout, zones: Readonly<Record<string, Zone>>): Layout {
  return { ...layout, manual: { ...layout.manual, ...zones } };
}
