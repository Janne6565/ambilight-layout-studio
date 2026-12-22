import type { Led, Zone } from "./types";

const ZONE_KEYS = ["hmin", "hmax", "vmin", "vmax"] as const;
const KNOWN_KEYS = new Set<string>([...ZONE_KEYS, "group", "disabled", "index", "hscan", "vscan"]);

export type ParseResult =
  | { readonly ok: true; readonly zones: readonly Zone[]; readonly notes: readonly string[] }
  | { readonly ok: false; readonly error: string };

type Entry = Readonly<Record<string, unknown>>;

const isEntry = (value: unknown): value is Entry =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Finds the LED list in a bare array, a HyperHDR configuration or a serverinfo reply. */
function findList(value: unknown): readonly unknown[] | null {
  if (Array.isArray(value)) return value;
  if (!isEntry(value)) return null;
  if (Array.isArray(value.leds)) return value.leds;
  return isEntry(value.info) && Array.isArray(value.info.leds) ? value.info.leds : null;
}

function readZone(entry: Entry): Zone | null {
  let source = entry;
  if (isEntry(entry.hscan) && isEntry(entry.vscan)) {
    const { hscan, vscan } = entry;
    source = { hmin: hscan.minimum, hmax: hscan.maximum, vmin: vscan.minimum, vmax: vscan.maximum };
  }
  const values: number[] = [];
  for (const key of ZONE_KEYS) {
    const value = source[key];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    values.push(value);
  }
  const [hmin, hmax, vmin, vmax] = values as [number, number, number, number];
  return entry.disabled === true ? { hmin, hmax, vmin, vmax, disabled: true } : { hmin, hmax, vmin, vmax };
}

/** The old Hyperion format numbers its LEDs. Order by that number and report what was odd about it. */
function sortByIndex(entries: readonly Entry[], notes: string[]): readonly Entry[] {
  const indexed = entries.map((entry) => ({ entry, index: entry.index }));
  if (!indexed.every((item): item is { entry: Entry; index: number } => typeof item.index === "number")) {
    return entries;
  }
  const unique = new Set(indexed.map((item) => item.index));
  const duplicates = entries.length - unique.size;
  const highest = indexed.reduce((max, item) => Math.max(max, item.index), 0);
  const gaps = highest + 1 - unique.size;
  if (duplicates > 0) notes.push(`${duplicates} doppelte Indizes, die LEDs werden fortlaufend nummeriert.`);
  if (gaps > 0) notes.push(`${gaps} fehlende Indizes, die Lücken werden geschlossen.`);
  return indexed.sort((a, b) => a.index - b.index).map((item) => item.entry);
}

export function parseLayout(text: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "Das ist kein gültiges JSON. Prüfe, ob der Text vollständig kopiert wurde." };
  }
  const list = findList(json);
  if (!list || list.length === 0) {
    return { ok: false, error: "Erwartet wird ein JSON-Array mit mindestens einer LED." };
  }
  const notes: string[] = [];
  const entries: Entry[] = [];
  for (const [index, item] of list.entries()) {
    if (!isEntry(item) || !readZone(item)) {
      return { ok: false, error: `Eintrag ${index} hat keine vollständigen Werte für hmin, hmax, vmin und vmax.` };
    }
    entries.push(item);
  }
  const zones = sortByIndex(entries, notes).flatMap((entry) => readZone(entry) ?? []);

  const outside = zones.filter((zone) => ZONE_KEYS.some((key) => zone[key] < 0 || zone[key] > 1)).length;
  if (outside > 0) notes.push(`${outside} LEDs haben Werte außerhalb von 0 bis 1.`);
  const disabled = zones.filter((zone) => zone.disabled).length;
  if (disabled > 0) notes.push(`${disabled} LEDs sind ausgeschaltet und bleiben es.`);
  if (entries.some((entry) => typeof entry.group === "number" && entry.group !== 0)) {
    notes.push("Gruppen werden nicht übernommen, beim Export steht überall group 0.");
  }
  const extra = [...new Set(entries.flatMap((entry) => Object.keys(entry)))].filter((key) => !KNOWN_KEYS.has(key));
  if (extra.length > 0) notes.push(`Diese Felder werden nicht übernommen: ${extra.join(", ")}.`);
  return { ok: true, zones, notes };
}

/** Differences below this are rounding and invisible in the picture. */
const SAME_VALUE = 1e-6;

/** LEDs that read another zone than before. Both lists need the same length. */
export const countDifferences = (a: readonly Zone[], b: readonly Zone[]) =>
  a.filter((zone, index) => {
    const other = b[index];
    if (!other || (zone.disabled ?? false) !== (other.disabled ?? false)) return true;
    return ZONE_KEYS.some((key) => Math.abs(zone[key] - other[key]) > SAME_VALUE);
  }).length;

export const sameZones = (a: readonly Zone[], b: readonly Zone[]) =>
  a.length === b.length && countDifferences(a, b) === 0;

/** HyperHDR's LED array, one LED per line. */
export function exportLayout(leds: readonly Led[]): string {
  const lines = leds.map((led) => {
    const values = ZONE_KEYS.map((key) => `"${key}": ${led[key]}`).join(", ");
    return `{ ${values}, "group": 0${led.disabled ? ', "disabled": true' : ""} }`;
  });
  return `[${lines.join(",\n")}]`;
}

export const exportFileName = (name: string) =>
  `${name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "layout"}.json`;
