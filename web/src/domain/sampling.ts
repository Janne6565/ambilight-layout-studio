import { clamp, isHorizontal, round4 } from "./geometry";
import type { Sampling, SamplingMode, Side, Zone } from "./types";

export const MODE_TEXT: Readonly<Record<SamplingMode, string>> = {
  precise: "Präzise",
  vibe: "Vibe",
  zones: "Feste Zonen",
};
export const MODES = Object.keys(MODE_TEXT) as readonly SamplingMode[];

export const defaultSampling = (side: Side, mode: SamplingMode = "precise"): Sampling => ({
  mode,
  depth: isHorizontal(side) ? 8 : 5,
  vibeWidth: 24,
  vibeDepth: 28,
  zoneNumber: isHorizontal(side) ? 6 : 4,
});

/** Where a segment lies along its side, as fractions of the picture edge. */
export interface Span {
  readonly start: number;
  readonly end: number;
  readonly count: number;
}

/** A window that is pushed back into the picture instead of being cut off at its edge. */
function windowAround(center: number, size: number): [number, number] {
  const width = Math.min(size, 1);
  const low = clamp(center - width / 2, 0, 1 - width);
  return [low, low + width];
}

function rangeAlongSide(sampling: Sampling, span: Span, k: number): [number, number] {
  const step = (span.end - span.start) / span.count;
  const center = span.start + (k + 0.5) * step;
  switch (sampling.mode) {
    case "precise":
      return windowAround(center, step);
    case "vibe":
      return windowAround(center, sampling.vibeWidth / 100);
    case "zones": {
      const low = clamp(span.start, 0, 0.99);
      const high = Math.max(low + 0.01, clamp(span.end, 0, 1));
      const width = (high - low) / sampling.zoneNumber;
      const zone = clamp(Math.floor((center - low) / width), 0, sampling.zoneNumber - 1);
      return [low + zone * width, low + (zone + 1) * width];
    }
  }
}

/** Zone of the k-th LED. LEDs beyond the picture get the zone at the nearest picture edge. */
export function computeZone(side: Side, sampling: Sampling, span: Span, k: number): Zone {
  const [low, high] = rangeAlongSide(sampling, span, k).map(round4) as [number, number];
  const depth = (sampling.mode === "vibe" ? sampling.vibeDepth : sampling.depth) / 100;
  switch (side) {
    case "bottom":
      return { hmin: low, hmax: high, vmin: round4(1 - depth), vmax: 1 };
    case "top":
      return { hmin: low, hmax: high, vmin: 0, vmax: round4(depth) };
    case "left":
      return { hmin: 0, hmax: round4(depth), vmin: low, vmax: high };
    case "right":
      return { hmin: round4(1 - depth), hmax: 1, vmin: low, vmax: high };
  }
}
