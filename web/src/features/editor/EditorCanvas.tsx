import { useMemo } from "react";
import { canvasClass, stageClass } from "@/app/Shell";
import { clamp, isHorizontal, type Point } from "@/domain/geometry";
import type { Led, Screen } from "@/domain/types";
import { CanvasText, DataFlow, NumberText, shiftOutward, viewBoxFor } from "@/features/shared/StripParts";
import { Backdrop, colorAt, Dots, Glow, Rails, Zones, zoneRect } from "@/features/shared/WallParts";
import { type Corner, useCanvasLogic } from "./useCanvasLogic";
import type { Editor } from "./useEditorLogic";
import { useShownColors } from "./useLiveColors";

const ACCENT = "#ffbd8a";
/** With more selected LEDs, their zones would hide the picture. */
const MAX_ZONE_MARKS = 24;
const CORNERS: readonly { id: Corner; x: 0 | 1; y: 0 | 1; cursor: string }[] = [
  { id: "tl", x: 0, y: 0, cursor: "nwse-resize" },
  { id: "tr", x: 1, y: 0, cursor: "nesw-resize" },
  { id: "bl", x: 0, y: 1, cursor: "nesw-resize" },
  { id: "br", x: 1, y: 1, cursor: "nwse-resize" },
];

/** Only these two are drawn again when live colours arrive. */
function ShownGlow({ editor }: { readonly editor: Editor }) {
  const { colors } = useShownColors(editor);
  return colors && <Glow leds={editor.leds} colors={colors} />;
}

function ShownDots({ editor }: { readonly editor: Editor }) {
  return <Dots leds={editor.leds} colors={useShownColors(editor).colors} />;
}

interface MarkProps {
  readonly led: Led;
  readonly screen: Screen;
  readonly fill: string;
  readonly opacity: number;
}

/** Links an LED to its zone: both outlined, with a line between them. */
function Mark({ led, screen, fill, opacity }: MarkProps) {
  const rect = zoneRect(led, screen);
  const x = clamp(led.x, rect.x, rect.x + rect.width);
  const y = clamp(led.y, rect.y, rect.y + rect.height);
  return (
    <g stroke={ACCENT} strokeWidth={0.9} strokeLinecap="round" fill={fill}>
      <path d={`M${led.x} ${led.y}L${x} ${y}`} />
      <rect {...rect} rx={1.2} fillOpacity={opacity} />
      <circle cx={led.x} cy={led.y} r={3} />
    </g>
  );
}

function SelectionMarks({ editor }: { readonly editor: Editor }) {
  const { selection, selected, hovered, leds, colors, setup } = editor;
  const hoveredLed = hovered === null || selected.includes(hovered) ? undefined : leds[hovered];
  const many = selection.length > MAX_ZONE_MARKS;
  const mark = (led: Led, opacity: number) => (
    <Mark key={led.key} led={led} screen={setup.screen} fill={colorAt(led, colors)} opacity={opacity} />
  );
  return (
    <>
      {selection.map((led) =>
        many ? (
          <circle key={led.key} cx={led.x} cy={led.y} r={2.4} fill="none" stroke={ACCENT} strokeWidth={0.6} />
        ) : (
          mark(led, selection.length > 6 ? 0.12 : 0.5)
        ),
      )}
      {hoveredLed && mark(hoveredLed, 0.5)}
    </>
  );
}

function ResizeHandles({ led, screen }: { readonly led: Led; readonly screen: Screen }) {
  const rect = zoneRect(led, screen);
  return CORNERS.map(({ id, x, y, cursor }) => {
    const cx = rect.x + x * rect.width + (x ? 1 : -1);
    const cy = rect.y + y * rect.height + (y ? 1 : -1);
    return (
      <g key={id} style={{ cursor }}>
        <rect data-corner={id} x={cx - 2.5} y={cy - 2.5} width={5} height={5} fill="transparent" />
        <rect
          data-corner={id}
          x={cx - 1.1}
          y={cy - 1.1}
          width={2.2}
          height={2.2}
          rx={0.6}
          fill={ACCENT}
          stroke="#131214"
          strokeWidth={0.4}
        />
      </g>
    );
  });
}

/** Size at which neighbouring numbers do not touch. */
function sizeForAll(leds: readonly Led[], led: Led): number {
  const [a, b] = leds;
  if (!a || !b) return 2.8;
  const pitch = Math.hypot(b.x - a.x, b.y - a.y);
  return Math.min(2.8, isHorizontal(led.side) ? pitch / (0.65 * String(led.index).length) : pitch);
}

function Numbers({ editor }: { readonly editor: Editor }) {
  const { leds, view, hovered } = editor;
  return leds.map((led) => {
    const props = { side: led.side, at: led, text: String(led.index) };
    if (led.index === hovered) return <NumberText key={led.key} {...props} size={6.5} weight={700} color="#fff" />;
    if (view.numbers === "all") return <NumberText key={led.key} {...props} size={sizeForAll(leds, led)} />;
    if (view.numbers === "tens" && led.index % 10 === 0) return <NumberText key={led.key} {...props} size={4.4} />;
    return null;
  });
}

/** Place for a word at the end of the strip: below or above a horizontal one, beyond the end of a vertical one. */
function endPlace(led: Led, neighbour: Led | undefined): Point {
  if (isHorizontal(led.side)) return shiftOutward(led.side, led, 19);
  const down = neighbour?.segmentId === led.segmentId ? led.y > neighbour.y : true;
  return { x: led.x, y: led.y + (down ? 9 : -9) };
}

function Ends({ leds }: { readonly leds: readonly Led[] }) {
  const first = leds[0];
  const last = leds.at(-1);
  if (!first || !last) return null;
  const style = { size: 5, weight: 700, color: ACCENT };
  return (
    <>
      <CanvasText at={endPlace(first, leds[1])} text="Start" {...style} />
      {last !== first && <CanvasText at={endPlace(last, leds.at(-2))} text="Ende" {...style} />}
    </>
  );
}

export function EditorCanvas({ editor }: { readonly editor: Editor }) {
  const { leds, view, setup, selection, hovered, runs } = editor;
  const { screen } = setup;
  const { svgRef, box, handlers } = useCanvasLogic(editor);
  const viewBox = useMemo(() => viewBoxFor(screen, leds), [screen, leds]);
  const main = selection.at(-1);
  return (
    <div className={stageClass}>
      <svg
        ref={svgRef}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the canvas is operated with the arrow keys
        tabIndex={0}
        role="application"
        aria-label="Leinwand mit LED-Strips. Pfeiltasten wählen die vorige oder nächste LED."
        viewBox={viewBox}
        className={canvasClass}
        style={{ cursor: hovered === null ? "crosshair" : "pointer" }}
        {...handlers}
      >
        {view.glow && <ShownGlow editor={editor} />}
        <Backdrop screen={screen} picture={editor.picture.picture} opacity={view.dim / 100} />
        {view.zones && <Zones leds={leds} screen={screen} />}
        <Rails runs={runs} />
        {view.flow && <DataFlow runs={runs} />}
        <ShownDots editor={editor} />
        <SelectionMarks editor={editor} />
        <Numbers editor={editor} />
        {view.flow && <Ends leds={leds} />}
        {main && view.zones && <ResizeHandles led={main} screen={screen} />}
        {box && (
          <rect {...box} fill={ACCENT} fillOpacity={0.1} stroke={ACCENT} strokeWidth={0.5} strokeDasharray="1.5 1" />
        )}
      </svg>
    </div>
  );
}
