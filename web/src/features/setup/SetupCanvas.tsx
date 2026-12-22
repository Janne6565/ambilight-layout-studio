import { useMemo } from "react";
import { stageClass } from "@/app/Shell";
import { formatNumber } from "@/domain/format";
import { isHorizontal, pointAt, STRIP_DISTANCE } from "@/domain/geometry";
import { findOverlaps, type SetupLed } from "@/domain/setup";
import type { Screen, Segment, Side } from "@/domain/types";
import { DataFlow, StartMark, StripText, viewBoxFor } from "@/features/shared/StripParts";
import { type Guide, useSetupCanvasLogic } from "./useSetupCanvasLogic";
import type { SetupEditor } from "./useSetupLogic";

const HALF_WIDTH = 2.6;

/** Rectangle around a stretch of a side. */
function stripRect(screen: Screen, side: Side, from: number, to: number, half = HALF_WIDTH) {
  const start = pointAt(screen, side, from, STRIP_DISTANCE);
  return isHorizontal(side)
    ? { x: from, y: start.y - half, width: to - from, height: 2 * half }
    : { x: start.x - half, y: from, width: 2 * half, height: to - from };
}

interface RailProps {
  readonly screen: Screen;
  readonly segment: Segment;
  readonly selected: boolean;
}

function Rail({ screen, segment, selected }: RailProps) {
  return (
    <rect
      {...stripRect(screen, segment.side, segment.position, segment.position + segment.length)}
      rx={0.8}
      fill={selected ? "#2b2f32" : "#1b1e20"}
      stroke={selected ? "#fff" : "#565c62"}
      strokeWidth={selected ? 0.7 : 0.4}
      strokeDasharray={segment.outputId ? undefined : "2 1.4"}
    />
  );
}

/** Filled: works. Ring: always off. Cross: not there. */
export function LedDot({ led }: { readonly led: SetupLed }) {
  if (led.missing) {
    const { x, y } = led;
    return <path d={`M${x - 1} ${y - 1}l2 2m0-2l-2 2`} stroke="#a3a9ae" strokeWidth={0.5} fill="none" />;
  }
  return (
    <circle
      cx={led.x}
      cy={led.y}
      r={1.35}
      fill={led.off ? "#0a0b0c" : led.index === null ? "#767c82" : "#e8eaec"}
      stroke={led.off ? "#e8eaec" : "none"}
      strokeWidth={0.4}
    />
  );
}

function GuideLine({ screen, guide }: { readonly screen: Screen; readonly guide: Guide }) {
  const from = pointAt(screen, guide.side, guide.at, 16);
  const to = pointAt(screen, guide.side, guide.at, -20);
  return <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#fff" strokeWidth={0.5} strokeDasharray="2 1.5" />;
}

/** Length of a segment, written along it. */
function Dimension({ screen, segment }: { readonly screen: Screen; readonly segment: Segment }) {
  const { side, position, length } = segment;
  const start = pointAt(screen, side, position, 19);
  const end = pointAt(screen, side, position + length, 19);
  const middle = pointAt(screen, side, position + length / 2, STRIP_DISTANCE);
  return (
    <g pointerEvents="none">
      <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="#7c8389" strokeWidth={0.4} />
      <StripText side={side} at={middle} text={`${formatNumber(length)} cm`} size={4.2} color="#d5d9dc" along />
    </g>
  );
}

function Grips({ screen, segment }: { readonly screen: Screen; readonly segment: Segment }) {
  const { side, position, length } = segment;
  return (["start", "end"] as const).map((part) => {
    const at = pointAt(screen, side, part === "start" ? position : position + length, STRIP_DISTANCE);
    const [width, height] = isHorizontal(side) ? [1.8, 7] : [7, 1.8];
    return (
      <g key={part} style={{ cursor: isHorizontal(side) ? "ew-resize" : "ns-resize" }}>
        <rect data-grip={part} x={at.x - 4} y={at.y - 4} width={8} height={8} fill="transparent" />
        <rect
          data-grip={part}
          x={at.x - width / 2}
          y={at.y - height / 2}
          width={width}
          height={height}
          fill="#fff"
          stroke="#000"
          strokeWidth={0.4}
        />
      </g>
    );
  });
}

/** Where the data cable of each output arrives. */
function Feeds({ editor }: { readonly editor: SetupEditor }) {
  const { draft, runs } = editor;
  return draft.outputs.map((output) => {
    const own = runs.filter((run) => draft.segments.find((s) => s.id === run.key)?.outputId === output.id);
    const run = output.reversed ? own.at(-1) : own[0];
    if (!run) return null;
    const at = output.reversed ? run.last : run.first;
    return (
      <StripText key={output.id} side={run.side} at={at} text={`GPIO ${output.gpio}`} size={4} color="#fff" along />
    );
  });
}

function Numbers({ leds }: { readonly leds: readonly SetupLed[] }) {
  return leds
    .filter((led) => led.index !== null && led.index % 10 === 0 && led.index > 0)
    .map((led) => <StripText key={`${led.segmentId}${led.k}`} side={led.side} at={led} text={String(led.index)} />);
}

export function SetupCanvas({ editor }: { readonly editor: SetupEditor }) {
  const { draft, leds, segment, view, runs, marked } = editor;
  const { screen, segments } = draft;
  const { svgRef, guide, handlers } = useSetupCanvasLogic(editor);
  const viewBox = useMemo(() => viewBoxFor(screen, leds, { x: 32, y: 34 }), [screen, leds]);
  const overlaps = useMemo(() => findOverlaps(draft), [draft]);
  const first = leds.find((led) => led.index === 0);
  const size = `${formatNumber(screen.width)} × ${formatNumber(screen.height)} cm`;
  return (
    <div className={stageClass}>
      <svg
        ref={svgRef}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the canvas is operated with the arrow keys
        tabIndex={0}
        role="application"
        aria-label="Leinwand mit Strip-Segmenten. Pfeiltasten verschieben das ausgewählte Segment um einen Zentimeter."
        viewBox={viewBox}
        className="absolute inset-0 size-full cursor-default touch-none select-none -outline-offset-3"
        {...handlers}
      >
        <defs>
          <pattern id="hatch" width={3} height={3} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={1.3} height={3} fill="#fff" />
          </pattern>
        </defs>
        <rect width={screen.width} height={screen.height} fill="#17191a" stroke="#7c8389" strokeWidth={0.5} />
        <text
          x={screen.width / 2}
          y={screen.height / 2}
          textAnchor="middle"
          fontSize={7}
          fill="#d5d9dc"
          className="font-sans font-semibold"
        >
          {size}
        </text>
        {segments.length === 0 && (
          <text x={screen.width / 2} y={screen.height / 2 + 10} textAnchor="middle" fontSize={5} fill="#a3a9ae">
            Noch keine Strips an dieser Leinwand
          </text>
        )}
        {view.dimensions && segments.map((s) => <Dimension key={s.id} screen={screen} segment={s} />)}
        {segments.map((s) => (
          <g key={s.id} style={{ cursor: s.id === segment?.id ? "move" : "pointer" }}>
            <Rail screen={screen} segment={s} selected={s.id === segment?.id} />
          </g>
        ))}
        {overlaps.map(({ first: a, second: b, from, to }) => (
          <rect
            key={`${a.id}${b.id}`}
            {...stripRect(screen, a.side, from, to, 4)}
            fill="url(#hatch)"
            stroke="#fff"
            strokeWidth={0.6}
          />
        ))}
        {view.flow && <DataFlow runs={runs} />}
        <g pointerEvents="none">
          {leds.map((led) => (
            <LedDot key={`${led.segmentId}${led.k}`} led={led} />
          ))}
          {leds
            .filter((led) => led.segmentId === segment?.id && marked.includes(led.k))
            .map((led) => (
              <circle key={led.k} cx={led.x} cy={led.y} r={2.4} fill="none" stroke="#fff" strokeWidth={0.7} />
            ))}
        </g>
        {view.numbers && <Numbers leds={leds} />}
        {view.flow && <Feeds editor={editor} />}
        {view.flow && first && <StartMark at={first} />}
        {segment && <Grips screen={screen} segment={segment} />}
        {guide && <GuideLine screen={screen} guide={guide} />}
      </svg>
    </div>
  );
}
