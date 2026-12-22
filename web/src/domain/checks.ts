import { leds as ledText } from "./format";
import { isHorizontal } from "./geometry";
import type { LayoutCheck, Led, Zone } from "./types";

/** Smaller gaps between two zones are rounding. */
const GAP_TOLERANCE = 0.003;

export const isOutOfRange = (zone: Zone) =>
  [zone.hmin, zone.hmax, zone.vmin, zone.vmax].some((value) => value < 0 || value > 1);
export const isEmptyZone = (zone: Zone) => zone.hmin >= zone.hmax || zone.vmin >= zone.vmax;
export const zoneKey = (zone: Zone) => [zone.hmin, zone.hmax, zone.vmin, zone.vmax].map((v) => v.toFixed(4)).join();

const indices = (leds: readonly Led[]) => leds.map((led) => led.index);

function groupBy(leds: readonly Led[], key: (led: Led) => string): Led[][] {
  const groups = new Map<string, Led[]>();
  for (const led of leds) {
    const group = groups.get(key(led));
    if (group) group.push(led);
    else groups.set(key(led), [led]);
  }
  return [...groups.values()];
}

/** LEDs next to a stretch of picture edge that no zone of their segment reads. */
function findGaps(segment: readonly Led[]): Led[] {
  const range = (led: Led): [number, number] => (isHorizontal(led.side) ? [led.hmin, led.hmax] : [led.vmin, led.vmax]);
  const sorted = [...segment].sort((a, b) => range(a)[0] - range(b)[0]);
  const found: Led[] = [];
  let furthest = sorted[0];
  for (const led of sorted) {
    if (furthest && range(led)[0] - range(furthest)[1] > GAP_TOLERANCE) found.push(furthest, led);
    if (!furthest || range(led)[1] > range(furthest)[1]) furthest = led;
  }
  return found;
}

function checkWled(count: number, wledCount: number | null, outputsMatch: boolean): LayoutCheck {
  if (wledCount === null) {
    return { level: "info", text: "Trage die LED-Anzahl aus WLED ein, dann wird sie hier verglichen." };
  }
  if (count === wledCount && !outputsMatch) {
    const text = "Die Anzahl stimmt, aber GPIO, Aufteilung oder Richtung der Ausgänge weichen in WLED vom Aufbau ab.";
    return { level: "warning", text, wled: true };
  }
  if (count === wledCount) return { level: "ok", text: "Die Anzahl stimmt mit WLED überein." };
  const text = `Das Layout hat ${ledText(count)}, in WLED sind ${wledCount} eingestellt. Farben landen sonst auf falschen LEDs.`;
  return { level: "error", text, wled: true };
}

export function checkLayout(leds: readonly Led[], wledCount: number | null, outputsMatch = true): LayoutCheck[] {
  if (leds.length === 0) {
    return [{ level: "error", text: "Der Aufbau hat kein verkabeltes Segment, das Layout enthält keine LEDs." }];
  }
  const checks = [checkWled(leds.length, wledCount, outputsMatch)];

  const outside = leds.filter(isOutOfRange);
  checks.push(
    outside.length > 0
      ? { level: "error", text: `${ledText(outside.length)} mit Werten außerhalb von 0 bis 1.`, leds: indices(outside) }
      : { level: "ok", text: "Alle Werte liegen zwischen 0 und 1." },
  );
  const empty = leds.filter(isEmptyZone);
  if (empty.length > 0) {
    const text = `${ledText(empty.length)} mit leerer Zone, weil min nicht kleiner als max ist.`;
    checks.push({ level: "error", text, leds: indices(empty) });
  }
  const active = leds.filter((led) => !led.disabled);
  const gaps = groupBy(active, (led) => led.segmentId)
    .map(findGaps)
    .filter((gap) => gap.length > 0);
  if (gaps.length > 0) {
    const names = gaps.map((gap) => gap[0]?.segmentName).join(", ");
    const text = `Zwischen Zonen bleiben Bildbereiche ohne LED (${names}).`;
    checks.push({ level: "warning", text, leds: [...new Set(indices(gaps.flat()))] });
  } else {
    checks.push({ level: "ok", text: "Keine Lücken zwischen benachbarten Zonen." });
  }
  const off = leds.filter((led) => led.disabled);
  if (off.length > 0) {
    const text = `${ledText(off.length)} ausgeschaltet. Sie bleiben schwarz und zählen weiter mit.`;
    checks.push({ level: "info", text, leds: indices(off) });
  }
  const shared = groupBy(active, zoneKey)
    .filter((group) => group.length > 1)
    .flat();
  if (shared.length > 0) {
    const text = `${ledText(shared.length)} teilen sich ihre Zone mit anderen. Bei Überhang und festen Zonen ist das gewollt.`;
    checks.push({ level: "info", text, leds: indices(shared).sort((a, b) => a - b) });
  }
  return checks;
}

const GRID = { width: 160, height: 90 } as const;

/** Share of the picture that at least one LED reads, 0 to 1. */
export function coverage(leds: readonly Led[]): number {
  const grid = new Uint8Array(GRID.width * GRID.height);
  const cell = (value: number, size: number) => Math.min(size, Math.max(0, Math.round(value * size)));
  for (const led of leds) {
    if (led.disabled) continue;
    for (let y = cell(led.vmin, GRID.height); y < cell(led.vmax, GRID.height); y++) {
      const row = y * GRID.width;
      grid.fill(1, row + cell(led.hmin, GRID.width), row + cell(led.hmax, GRID.width));
    }
  }
  return grid.reduce((sum, value) => sum + value, 0) / grid.length;
}
