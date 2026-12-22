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

const ARROW_POSITIONS = [0.12, 0.31, 0.5, 0.69, 0.88] as const;
const ARROW_OFFSET = STRIP_DISTANCE - 4.6;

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

/** Arrows along each run and dashed lines where the data jumps to the next one. */
export function DataFlow({ runs }: { readonly runs: readonly Run[] }) {
  return (
    <g pointerEvents="none" fill="none">
      {runs.map((run, index) => {
        const previous = runs[index - 1];
        if (!previous) return null;
        const { last } = previous;
        const { first } = run;
        return (
          <line
            key={run.key}
            x1={last.x}
            y1={last.y}
            x2={first.x}
            y2={first.y}
            stroke="#a3a9ae"
            strokeWidth={0.4}
            strokeDasharray="1.6 1.4"
          />
        );
      })}
      {runs
        .filter((run) => run.to > run.from)
        .flatMap(({ key, side, first, last }) => {
          const angle = isHorizontal(side) ? (last.x >= first.x ? 0 : 180) : last.y >= first.y ? 90 : 270;
          return ARROW_POSITIONS.map((t) => {
            const x = first.x + (last.x - first.x) * t + INWARD[side].x * ARROW_OFFSET;
            const y = first.y + (last.y - first.y) * t + INWARD[side].y * ARROW_OFFSET;
            const transform = `translate(${x} ${y}) rotate(${angle})`;
            const d = "M-1.1-1.4 1.1 0-1.1 1.4";
            return <path key={`${key}${t}`} d={d} transform={transform} stroke="#fff" strokeWidth={0.6} />;
          });
        })}
    </g>
  );
}

interface StripTextProps {
  readonly side: Side;
  readonly at: Point;
  readonly text: string;
  readonly size?: number;
  readonly color?: string;
  /** Runs along the strip instead of pointing away from it. */
  readonly along?: boolean;
}

/** Label next to the strip, turned so that neighbours do not collide. */
export function StripText({ side, at, text, size = 3.6, color = "#b3b9be", along = false }: StripTextProps) {
  const { x, y } = shiftOutward(side, at, along ? 16 : 4);
  const rotation = isHorizontal(side) === along ? 0 : -90;
  const anchor = along ? "middle" : side === "bottom" || side === "left" ? "end" : "start";
  return (
    <text
      transform={`translate(${x} ${y}) rotate(${rotation})`}
      textAnchor={anchor}
      dominantBaseline="central"
      fontSize={size}
      fill={color}
      stroke="#0a0b0c"
      strokeWidth={0.8}
      paintOrder="stroke"
      pointerEvents="none"
      className="font-medium font-mono"
    >
      {text}
    </text>
  );
}

export const StartMark = ({ at }: { readonly at: Point }) => (
  <rect
    x={at.x - 2.7}
    y={at.y - 2.7}
    width={5.4}
    height={5.4}
    fill="none"
    stroke="#fff"
    strokeWidth={0.8}
    pointerEvents="none"
  />
);

/** View that shows the screen and every point, with room for labels. */
export function viewBoxFor(screen: Screen, points: readonly Point[], margin: Point = { x: 27, y: 29 }): string {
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
