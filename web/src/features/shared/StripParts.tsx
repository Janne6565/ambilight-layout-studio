import { isHorizontal, type Point, STRIP_DISTANCE } from "@/domain/geometry";
import type { Screen, Side } from "@/domain/types";

/** One stretch of strip in data direction. */
export interface Run {
  readonly key: string;
  readonly name: string;
  readonly side: Side;
  readonly first: Point;
  readonly last: Point;
  readonly from: number;
  readonly to: number;
}

/** Colours that tell the outputs apart. */
const OUTPUT_TINTS = ["#ffbd8a", "#8fbfff", "#a9d8b4", "#e3b5f0"] as const;
export const NO_OUTPUT_TINT = "#8f8b88";
export const outputTint = (index: number) => OUTPUT_TINTS[index % OUTPUT_TINTS.length] ?? NO_OUTPUT_TINT;

const ARROW_POSITIONS = [0.15, 0.38, 0.62, 0.85] as const;
const ARROW_OFFSET = 6;

const INWARD: Readonly<Record<Side, Point>> = {
  bottom: { x: 0, y: -1 },
  top: { x: 0, y: 1 },
  left: { x: 1, y: 0 },
  right: { x: -1, y: 0 },
};

export const shiftOutward = (side: Side, point: Point, distance: number): Point => ({
  x: point.x - INWARD[side].x * distance,
  y: point.y - INWARD[side].y * distance,
});

interface DataFlowProps {
  readonly runs: readonly Run[];
  /** Arrows between strip and picture instead of outside. */
  readonly inside?: boolean;
}

/** Arrows along each run and dotted lines where the data jumps to the next one. */
export function DataFlow({ runs, inside = false }: DataFlowProps) {
  const offset = inside ? -ARROW_OFFSET : ARROW_OFFSET;
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {runs.map((run, index) => {
        const previous = runs[index - 1];
        if (!previous) return null;
        const { x, y } = previous.last;
        const d = `M${x} ${y}L${run.first.x} ${run.first.y}`;
        return <path key={run.key} d={d} stroke={NO_OUTPUT_TINT} strokeWidth={0.6} strokeDasharray="0.1 2.4" />;
      })}
      {runs
        .filter((run) => run.to > run.from)
        .flatMap(({ key, side, first, last }) => {
          const angle = isHorizontal(side) ? (last.x >= first.x ? 0 : 180) : last.y >= first.y ? 90 : 270;
          return ARROW_POSITIONS.map((t) => {
            const on = { x: first.x + (last.x - first.x) * t, y: first.y + (last.y - first.y) * t };
            const { x, y } = shiftOutward(side, on, offset);
            const transform = `translate(${x} ${y}) rotate(${angle})`;
            return (
              <path
                key={`${key}${t}`}
                d="M-1-1.5 .8 0-1 1.5"
                transform={transform}
                stroke="#f3f1ee"
                strokeWidth={0.8}
              />
            );
          });
        })}
    </g>
  );
}

interface CanvasTextProps {
  readonly at: Point;
  readonly text: string;
  readonly size: number;
  readonly color?: string;
  readonly weight?: number;
  readonly anchor?: "start" | "middle" | "end";
  readonly rotation?: number;
}

export function CanvasText({ at, text, size, color = "#c9c5c1", weight = 500, ...rest }: CanvasTextProps) {
  return (
    <text
      transform={`translate(${at.x} ${at.y}) rotate(${rest.rotation ?? 0})`}
      textAnchor={rest.anchor ?? "middle"}
      dominantBaseline="central"
      fontSize={size}
      fontWeight={weight}
      fill={color}
      pointerEvents="none"
    >
      {text}
    </text>
  );
}

interface NumberTextProps extends Omit<CanvasTextProps, "anchor" | "rotation"> {
  readonly side: Side;
}

/** Number outside the strip, next to its LED. */
export function NumberText({ side, at, ...props }: NumberTextProps) {
  const place = shiftOutward(side, at, isHorizontal(side) ? 11 : 9.5);
  return <CanvasText at={place} anchor={side === "left" ? "end" : side === "right" ? "start" : "middle"} {...props} />;
}

interface RailProps {
  readonly from: Point;
  readonly to: Point;
  readonly color?: string;
  readonly width?: number;
}

/** The strip itself, a round bar from the first to the last LED. */
export const Rail = ({ from, to, color = "#252428", width = 6.4 }: RailProps) => (
  <path
    d={`M${from.x} ${from.y}L${to.x} ${to.y}`}
    stroke={color}
    strokeWidth={width}
    strokeLinecap="round"
    fill="none"
  />
);

/** View that shows the screen and every point, with room for labels. */
export function viewBoxFor(screen: Screen, points: readonly Point[], margin: Point = { x: 30, y: 32 }): string {
  let { x: padX, y: padY } = margin;
  for (const { x, y } of points) {
    padX = Math.max(padX, margin.x - STRIP_DISTANCE - x, margin.x + x - screen.width - STRIP_DISTANCE);
    padY = Math.max(padY, margin.y - 20 - y, margin.y + y - screen.height - 20);
  }
  return [-padX, -padY, screen.width + 2 * padX, screen.height + 2 * padY].map((v) => v.toFixed(1)).join(" ");
}

/** Pointer position in picture coordinates. */
export function svgPoint(svg: SVGSVGElement, event: { clientX: number; clientY: number }): Point {
  const matrix = svg.getScreenCTM()?.inverse();
  if (!matrix) return { x: 0, y: 0 };
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
  return { x, y };
}
