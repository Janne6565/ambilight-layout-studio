export const SIDES = ["bottom", "left", "top", "right"] as const;
export type Side = (typeof SIDES)[number];

export type SamplingMode = "precise" | "vibe" | "zones";
export type SegmentValue = "count" | "density" | "length";
export type Ratio = "16:9" | "21:9" | "4:3" | "free";

/** Part of the picture an LED averages, as fractions. v = 0 is the upper edge. */
export interface Zone {
  readonly hmin: number;
  readonly hmax: number;
  readonly vmin: number;
  readonly vmax: number;
  readonly disabled?: boolean;
}

/** Projection surface in centimetres. */
export interface Screen {
  readonly width: number;
  readonly height: number;
  readonly ratio: Ratio;
}

/**
 * One physical piece of strip. Positions within it (`k`, `missing`, `off`) always count from the left
 * or upper end, no matter which way the data runs.
 */
export interface Segment {
  readonly id: string;
  readonly name: string;
  readonly side: Side;
  readonly count: number;
  /** LEDs per metre. */
  readonly density: number;
  /** Centimetres. */
  readonly length: number;
  /** Which of count, density and length follows from the other two. */
  readonly computed: SegmentValue;
  /** Centimetres from the left or upper picture edge. Negative means overhang. */
  readonly position: number;
  /** Data runs right to left, or bottom to top. */
  readonly reversed: boolean;
  readonly outputId: string | null;
  /** Cut off: gets no index. */
  readonly missing: readonly number[];
  /** Present but always dark: keeps its index. */
  readonly off: readonly number[];
}

export interface Output {
  readonly id: string;
  readonly gpio: number;
  readonly reversed: boolean;
}

/** What physically hangs on the wall. The segment order within an output is the data order. */
export interface Setup {
  readonly id: string;
  readonly name: string;
  readonly screen: Screen;
  readonly segments: readonly Segment[];
  readonly outputs: readonly Output[];
  readonly updatedAt: string;
}

/** How the LEDs of a segment read the picture. Sizes are percentages of the picture. */
export interface Sampling {
  readonly mode: SamplingMode;
  readonly depth: number;
  readonly vibeWidth: number;
  readonly vibeDepth: number;
  readonly zoneNumber: number;
}

export type ZoneMap = Readonly<Record<string, Zone>>;

export interface Layout {
  readonly id: string;
  readonly setupId: string;
  readonly name: string;
  readonly sampling: Readonly<Record<string, Sampling>>;
  readonly overhangOff: boolean;
  /** Zones taken over from an import, by LED key. Changing the segment's sampling drops them. */
  readonly imported: ZoneMap;
  /** Zones changed by hand, by LED key. They win over everything else. */
  readonly manual: ZoneMap;
  readonly updatedAt: string;
}

export interface Workspace {
  readonly schema: number;
  readonly version: number;
  readonly currentSetupId: string;
  readonly activeLayoutId: string | null;
  /** LED count configured in WLED, if known. */
  readonly wledCount: number | null;
  readonly setups: readonly Setup[];
  readonly layouts: readonly Layout[];
  /** Secrets of the addresses that activate a layout, by layout id. */
  readonly webhooks: Readonly<Record<string, string>>;
}

/** One LED in data order, with its place on the wall (cm) and its zone. */
export interface Led extends Zone {
  readonly index: number;
  readonly key: string;
  readonly segmentId: string;
  readonly segmentName: string;
  readonly side: Side;
  readonly x: number;
  readonly y: number;
  readonly disabled: boolean;
  /** Lies beyond the picture edge. */
  readonly overhang: boolean;
}

export type CheckLevel = "ok" | "info" | "warning" | "error";

export interface LayoutCheck {
  readonly level: CheckLevel;
  readonly text: string;
  /** LED indices the check is about. */
  readonly leds?: readonly number[];
  /** The outputs in WLED are the problem. */
  readonly wled?: boolean;
}
