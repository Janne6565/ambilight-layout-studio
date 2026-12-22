import { useMemo } from "react";
import { canvasClass, stageClass } from "@/app/Shell";
import { formatNumber, leds } from "@/domain/format";
import { isHorizontal, pointAt, STRIP_DISTANCE } from "@/domain/geometry";
import { findOverlaps, type SetupLed, totalLeds } from "@/domain/setup";
import type { Screen, Segment, Side } from "@/domain/types";
import {
  CanvasText,
  DataFlow,
  NO_OUTPUT_TINT,
  NumberText,
  outputTint,
  Rail,
  viewBoxFor,
} from "@/features/shared/StripParts";
import { type Guide, useSetupCanvasLogic } from "./useSetupCanvasLogic";
import type { SetupEditor } from "./useSetupLogic";

const MARGIN = { x: 44, y: 38 };
const MISSING = "#a9a5a1";
const PLAIN = "#f3f1ee";

/** Rectangle around a stretch of a side. */
function stripRect(screen: Screen, side: Side, from: number, to: number, half: number) {
  const start = pointAt(screen, side, from, STRIP_DISTANCE);
  return isHorizontal(side)
    ? { x: from, y: start.y - half, width: to - from, height: 2 * half }
    : { x: start.x - half, y: from, width: 2 * half, height: to - from };
}

interface SegmentRailProps {
  readonly screen: Screen;
  readonly segment: Segment;
  readonly selected: boolean;
  /** Colour of the output, while the wiring is shown. */
  readonly tint: string | null;
}

function SegmentRail({ screen, segment, selected, tint }: SegmentRailProps) {
  const { side, position, length, count } = segment;
  const cap = length / count / 2;
  const from = pointAt(screen, side, position + cap, STRIP_DISTANCE);
  const to = pointAt(screen, side, position + length - cap, STRIP_DISTANCE);
  return (
    <g style={{ cursor: "grab" }}>
      <Rail from={from} to={to} color={tint ?? (selected ? "#ffbd8a" : "#3a393e")} width={selected ? 9 : 7.6} />
      <Rail from={from} to={to} color={selected ? "#37302b" : "#1f1e21"} width={6.6} />
    </g>
  );
}

/** Filled: works. Ring: always off. Cross: not there. */
export function LedDot({ led, color = PLAIN }: { readonly led: SetupLed; readonly color?: string }) {
  const { x, y } = led;
  if (led.missing) {
    return <path d={`M${x - 1} ${y - 1}l2 2m0-2l-2 2`} stroke={MISSING} strokeWidth={0.6} strokeLinecap="round" />;
  }
  if (led.off) return <circle cx={x} cy={y} r={1.2} fill="none" stroke={PLAIN} strokeWidth={0.5} />;
  return <circle cx={x} cy={y} r={1.45} fill={color} />;
}

function GuideLine({ screen, guide }: { readonly screen: Screen; readonly guide: Guide }) {
  const from = pointAt(screen, guide.side, guide.at, 16);
  const to = pointAt(screen, guide.side, guide.at, -20);
  const d = `M${from.x} ${from.y}L${to.x} ${to.y}`;
  return <path d={d} stroke="#ffbd8a" strokeWidth={0.6} strokeLinecap="round" strokeDasharray="0.1 2.4" />;
}

/** Length of a segment, written along it. */
function Dimension({ screen, segment }: { readonly screen: Screen; readonly segment: Segment }) {
  const { side, position, length } = segment;
  const flat = isHorizontal(side);
  const distance = flat ? 25 : 29;
  const ends = [position, position + length].map((along) => pointAt(screen, side, along, distance));
  const middle = pointAt(screen, side, position + length / 2, distance + 6);
  const tick = flat ? "m0-1.5v3" : "m-1.5 0h3";
  const d = ends.map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${x} ${y}`).join("");
  return (
    <g pointerEvents="none">
      <path
        d={d + ends.map(({ x, y }) => `M${x} ${y}${tick}`).join("")}
        stroke="#6f6c70"
        strokeWidth={0.5}
        strokeLinecap="round"
      />
      <CanvasText
        at={middle}
        text={`${formatNumber(length)} cm`}
        size={5}
        weight={600}
        color={PLAIN}
        rotation={flat ? 0 : side === "left" ? -90 : 90}
      />
    </g>
  );
}

function Grips({ screen, segment }: { readonly screen: Screen; readonly segment: Segment }) {
  const { side, position, length } = segment;
  return (["start", "end"] as const).map((part) => {
    const at = pointAt(screen, side, part === "start" ? position : position + length, STRIP_DISTANCE);
    const [width, height] = isHorizontal(side) ? [2.4, 9] : [9, 2.4];
    return (
      <g key={part} style={{ cursor: isHorizontal(side) ? "ew-resize" : "ns-resize" }}>
        <rect data-grip={part} x={at.x - 4} y={at.y - 4} width={8} height={8} fill="transparent" />
        <rect
          data-grip={part}
          x={at.x - width / 2}
          y={at.y - height / 2}
          width={width}
          height={height}
          rx={1.2}
          fill="#ffbd8a"
          stroke="#131214"
          strokeWidth={0.4}
        />
      </g>
    );
  });
}

/** Where the data cable of each output arrives. */
function Feeds({ editor }: { readonly editor: SetupEditor }) {
  const { draft, runs } = editor;
  return draft.outputs.map((output, index) => {
    const own = runs.filter((run) => draft.segments.find((s) => s.id === run.key)?.outputId === output.id);
    const run = output.reversed ? own.at(-1) : own[0];
    const segment = draft.segments.find((s) => s.id === run?.key);
    if (!run || !segment) return null;
    const at = output.reversed ? run.last : run.first;
    // Beyond the end where the cable arrives.
    const lead = segment.reversed === output.reversed ? -1 : 1;
    const flat = isHorizontal(run.side);
    return (
      <CanvasText
        key={output.id}
        at={flat ? { x: at.x + 8 * lead, y: at.y } : { x: at.x, y: at.y + 9 * lead }}
        text={`GPIO ${output.gpio}`}
        size={5}
        weight={700}
        color={outputTint(index)}
        anchor={flat ? (lead > 0 ? "start" : "end") : "middle"}
      />
    );
  });
}

function Numbers({ leds }: { readonly leds: readonly SetupLed[] }) {
  return leds
    .filter((led) => led.index !== null && led.index % 10 === 0)
    .map((led) => (
      <NumberText key={`${led.segmentId}${led.k}`} side={led.side} at={led} text={String(led.index)} size={4.4} />
    ));
}

function ScreenText({ editor }: { readonly editor: SetupEditor }) {
  const { screen, segments } = editor.draft;
  const x = screen.width / 2;
  const y = screen.height / 2;
  const size = `${formatNumber(screen.width)} × ${formatNumber(screen.height)} cm`;
  const total = segments.length > 0 ? leds(totalLeds(editor.draft)) : "Noch keine Strips an dieser Leinwand";
  return (
    <>
      <CanvasText at={{ x, y: y - 4 }} text={size} size={9} weight={700} color={PLAIN} />
      <CanvasText at={{ x, y: y + 7 }} text={total} size={5} color="#b9b5b1" />
    </>
  );
}

function Leds({ editor, tintOf }: { readonly editor: SetupEditor; readonly tintOf: (id: string) => string | null }) {
  const { segment, marked } = editor;
  return (
    <g pointerEvents="none" fill="none">
      {editor.leds.map((led) => (
        <LedDot
          key={`${led.segmentId}${led.k}`}
          led={led}
          color={(led.index !== null && tintOf(led.segmentId)) || undefined}
        />
      ))}
      {editor.leds
        .filter((led) => led.segmentId === segment?.id && marked.includes(led.k))
        .map((led) => (
          <circle key={led.k} cx={led.x} cy={led.y} r={2.4} stroke="#ffbd8a" strokeWidth={0.9} />
        ))}
    </g>
  );
}

function Overlaps({ editor }: { readonly editor: SetupEditor }) {
  const { draft } = editor;
  const overlaps = useMemo(() => findOverlaps(draft), [draft]);
  return (
    <>
      <defs>
        <pattern id="hatch" width={3} height={3} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={1.3} height={3} fill="#ff9c8f" />
        </pattern>
      </defs>
      {overlaps.map(({ first, second, from, to }) => (
        <rect
          key={`${first.id}${second.id}`}
          {...stripRect(draft.screen, first.side, from, to, 4.5)}
          rx={2}
          fill="url(#hatch)"
          stroke="#ff9c8f"
          strokeWidth={0.6}
          pointerEvents="none"
        />
      ))}
    </>
  );
}

export function SetupCanvas({ editor }: { readonly editor: SetupEditor }) {
  const { draft, leds: all, segment, view, runs, tab } = editor;
  const { screen, segments, outputs } = draft;
  const { svgRef, guide, handlers } = useSetupCanvasLogic(editor);
  const viewBox = useMemo(() => viewBoxFor(screen, all, MARGIN), [screen, all]);
  const tintOf = (id: string) => {
    if (tab !== "wiring") return null;
    const output = outputs.findIndex((o) => o.id === segments.find((s) => s.id === id)?.outputId);
    return output < 0 ? NO_OUTPUT_TINT : outputTint(output);
  };
  return (
    <div className={stageClass}>
      <svg
        ref={svgRef}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the canvas is operated with the arrow keys
        tabIndex={0}
        role="application"
        aria-label="Leinwand mit Strip-Segmenten. Pfeiltasten verschieben das ausgewählte Segment um einen Zentimeter."
        viewBox={viewBox}
        className={canvasClass}
        {...handlers}
      >
        <rect width={screen.width} height={screen.height} rx={4} fill="#1f1e21" />
        <ScreenText editor={editor} />
        {guide && <GuideLine screen={screen} guide={guide} />}
        {segments.map((s) => (
          <SegmentRail key={s.id} screen={screen} segment={s} selected={s.id === segment?.id} tint={tintOf(s.id)} />
        ))}
        <Leds editor={editor} tintOf={tintOf} />
        <Overlaps editor={editor} />
        {view.flow && <DataFlow runs={runs} inside />}
        {view.dimensions && segments.map((s) => <Dimension key={s.id} screen={screen} segment={s} />)}
        {view.numbers && <Numbers leds={all} />}
        {view.flow && <Feeds editor={editor} />}
        {segment && <Grips screen={screen} segment={segment} />}
      </svg>
    </div>
  );
}
