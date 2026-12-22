import { newId } from "./format";
import { edgeLength, pointAt, STRIP_DISTANCE } from "./geometry";
import { computeZone, defaultSampling, MODE_TEXT, type Span } from "./sampling";
import { wiredSegments } from "./setup";
import type { Layout, Led, Sampling, SamplingMode, Screen, Segment, Setup, ZoneMap } from "./types";

const EDGE_TOLERANCE = 1e-6;

export const ledKey = (segmentId: string, k: number) => `${segmentId}:${k}`;
export const segmentOfKey = (key: string) => key.slice(0, key.lastIndexOf(":"));

export function spanOf(screen: Screen, segment: Segment): Span {
  const edge = edgeLength(screen, segment.side);
  return { start: segment.position / edge, end: (segment.position + segment.length) / edge, count: segment.count };
}

export const samplingOf = (layout: Layout, segment: Segment): Sampling =>
  layout.sampling[segment.id] ?? defaultSampling(segment.side);

export function createLayout(setup: Setup, name: string, mode: SamplingMode = "precise"): Layout {
  return {
    id: newId("l"),
    setupId: setup.id,
    name,
    sampling: Object.fromEntries(setup.segments.map((s) => [s.id, defaultSampling(s.side, mode)])),
    overhangOff: false,
    imported: {},
    manual: {},
    updatedAt: new Date().toISOString(),
  };
}

/** Computes all LEDs in data order: what HyperHDR will get. */
export function compileLayout(setup: Setup, layout: Layout): Led[] {
  const result: Led[] = [];
  for (const segment of wiredSegments(setup)) {
    const span = spanOf(setup.screen, segment);
    const step = (span.end - span.start) / span.count;
    const sampling = samplingOf(layout, segment);
    const missing = new Set(segment.missing);
    const off = new Set(segment.off);
    for (let n = 0; n < segment.count; n++) {
      const k = segment.reversed ? segment.count - 1 - n : n;
      if (missing.has(k)) continue;
      const key = ledKey(segment.id, k);
      const center = span.start + (k + 0.5) * step;
      const overhang = center < -EDGE_TOLERANCE || center > 1 + EDGE_TOLERANCE;
      const zone = layout.manual[key] ?? layout.imported[key] ?? computeZone(segment.side, sampling, span, k);
      const along = center * edgeLength(setup.screen, segment.side);
      result.push({
        hmin: zone.hmin,
        hmax: zone.hmax,
        vmin: zone.vmin,
        vmax: zone.vmax,
        ...pointAt(setup.screen, segment.side, along, STRIP_DISTANCE),
        index: result.length,
        key,
        segmentId: segment.id,
        segmentName: segment.name,
        side: segment.side,
        overhang,
        disabled: off.has(k) || (layout.overhangOff && overhang) || Boolean(layout.imported[key]?.disabled),
      });
    }
  }
  return result;
}

/** Drops all zones that belong to the given segments. */
export const withoutSegments = (zones: ZoneMap, segmentIds: readonly string[]): ZoneMap =>
  Object.fromEntries(Object.entries(zones).filter(([key]) => !segmentIds.includes(segmentOfKey(key))));

/** Changes the sampling of some segments. Their imported zones make way for computed ones. */
export function updateSampling(layout: Layout, segments: readonly Segment[], patch: Partial<Sampling>): Layout {
  const sampling = { ...layout.sampling };
  for (const segment of segments) sampling[segment.id] = { ...samplingOf(layout, segment), ...patch };
  const ids = segments.map((segment) => segment.id);
  return { ...layout, sampling, imported: withoutSegments(layout.imported, ids) };
}

export function modeText(setup: Setup, layout: Layout): string {
  const modes = new Set(wiredSegments(setup).map((segment) => samplingOf(layout, segment).mode));
  const [first] = modes;
  if (!first) return "Keiner";
  return modes.size === 1 ? MODE_TEXT[first] : "Gemischt";
}

/** Number of zones that do not follow the generator. */
export const customZoneCount = (layout: Layout) =>
  new Set([...Object.keys(layout.manual), ...Object.keys(layout.imported)]).size;
