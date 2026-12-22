import { memo, useMemo } from "react";
import { stageClass } from "@/app/Shell";
import { zoneKey } from "@/domain/checks";
import type { Led, Screen } from "@/domain/types";
import { DataFlow, StartMark, StripText, viewBoxFor } from "@/features/shared/StripParts";
import { LiveTag } from "./LiveTag";
import { type Color, cssColor, type Picture } from "./picture";
import { type Corner, useCanvasLogic } from "./useCanvasLogic";
import type { Editor } from "./useEditorLogic";
import { useShownColors } from "./useLiveColors";

const NEUTRAL = "#8b9197";
const OFF = "#050606";
const CORNERS: readonly { id: Corner; x: 0 | 1; y: 0 | 1; cursor: string }[] = [
  { id: "tl", x: 0, y: 0, cursor: "nwse-resize" },
  { id: "tr", x: 1, y: 0, cursor: "nesw-resize" },
  { id: "bl", x: 0, y: 1, cursor: "nesw-resize" },
  { id: "br", x: 1, y: 1, cursor: "nwse-resize" },
];

const zoneRect = (led: Led, screen: Screen) => ({
  x: led.hmin * screen.width,
  y: led.vmin * screen.height,
  width: Math.max(0, (led.hmax - led.hmin) * screen.width),
  height: Math.max(0, (led.vmax - led.vmin) * screen.height),
});

const colorAt = (led: Led, colors: readonly Color[] | null) => {
  const color = colors?.[led.index];
  return led.disabled ? OFF : color ? cssColor(color) : NEUTRAL;
};

interface BackdropProps {
  readonly screen: Screen;
  readonly picture: Picture | null;
  readonly opacity: number;
}

export const Backdrop = memo(function Backdrop({ screen, picture, opacity }: BackdropProps) {
  const size = { width: screen.width, height: screen.height };
  return (
    <>
      <rect {...size} fill="#17191a" />
      {picture && <image href={picture.url} {...size} preserveAspectRatio="none" opacity={opacity} />}
      <rect {...size} fill="none" stroke="#7c8389" strokeWidth={0.5} />
    </>
  );
});

interface ZonesProps {
  readonly leds: readonly Led[];
  readonly screen: Screen;
}

/** Every distinct zone once, fainter when many overlap. */
const Zones = memo(function Zones({ leds, screen }: ZonesProps) {
  const active = leds.filter((led) => !led.disabled);
  const unique = [...new Map(active.map((led) => [zoneKey(led), led])).values()];
  const area = unique.reduce((sum, led) => sum + (led.hmax - led.hmin) * (led.vmax - led.vmin), 0);
  const dense = area > 2;
  return (
    <g
      fill="#fff"
      fillOpacity={dense ? 0.01 : 0.06}
      stroke="#fff"
      strokeOpacity={dense ? 0.22 : 0.55}
      strokeWidth={0.3}
    >
      {unique.map((led) => (
        <rect key={led.key} {...zoneRect(led, screen)} />
      ))}
    </g>
  );
});

interface DotsProps {
  readonly leds: readonly Led[];
  readonly colors: readonly Color[] | null;
}

const Glow = memo(function Glow({ leds, colors }: DotsProps) {
  return (
    <g filter="url(#glow)" opacity={0.55}>
      {leds.map((led) => (
        <circle key={led.key} cx={led.x} cy={led.y} r={11} fill={colorAt(led, colors)} />
      ))}
    </g>
  );
});

const Dots = memo(function Dots({ leds, colors }: DotsProps) {
  return leds.map((led) => (
    <circle
      key={led.key}
      cx={led.x}
      cy={led.y}
      r={1.45}
      fill={colorAt(led, colors)}
      stroke={led.disabled ? "#767c82" : "#0a0b0c"}
      strokeWidth={0.35}
    />
  ));
});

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

/** Links an LED to its zone by outlining both. */
function Mark({ led, screen, fill, opacity }: MarkProps) {
  const rect = zoneRect(led, screen);
  return (
    <g>
      <rect {...rect} fill={fill} fillOpacity={opacity} stroke="#000" strokeWidth={1.5} />
      <rect {...rect} fill="none" stroke="#fff" strokeWidth={0.7} />
      <circle cx={led.x} cy={led.y} r={2.4} fill="none" stroke="#fff" strokeWidth={0.7} />
    </g>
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
          fill="#fff"
          stroke="#000"
          strokeWidth={0.4}
        />
      </g>
    );
  });
}

function Numbers({ editor }: { readonly editor: Editor }) {
  const { leds, view, hovered } = editor;
  return leds.map((led) => {
    const isHovered = led.index === hovered;
    const shown = view.numbers === "all" || (view.numbers === "tens" && led.index % 10 === 0);
    if (!shown && !isHovered) return null;
    const size = isHovered ? 5 : view.numbers === "all" ? 3 : 3.6;
    const color = isHovered ? "#fff" : undefined;
    return <StripText key={led.key} side={led.side} at={led} text={String(led.index)} size={size} color={color} />;
  });
}

function Ends({ leds }: { readonly leds: readonly Led[] }) {
  const first = leds[0];
  const last = leds.at(-1);
  if (!first || !last) return null;
  return (
    <>
      <StartMark at={first} />
      <StripText side={first.side} at={first} text="START" size={4.2} color="#fff" along />
      {last !== first && <StripText side={last.side} at={last} text="ENDE" size={4.2} color="#fff" along />}
    </>
  );
}

export function EditorCanvas({ editor }: { readonly editor: Editor }) {
  const { leds, colors, view, setup, selection, hovered, runs, selected } = editor;
  const { screen } = setup;
  const { svgRef, box, handlers } = useCanvasLogic(editor);
  const viewBox = useMemo(() => viewBoxFor(screen, leds), [screen, leds]);
  const hoveredLed = hovered === null || selected.includes(hovered) ? undefined : leds[hovered];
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
        className="absolute inset-0 size-full touch-none select-none -outline-offset-3"
        style={{ cursor: hovered === null ? "crosshair" : "pointer" }}
        {...handlers}
      >
        <defs>
          <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={8} />
          </filter>
        </defs>
        {view.glow && <ShownGlow editor={editor} />}
        <Backdrop screen={screen} picture={editor.picture.picture} opacity={view.dim / 100} />
        {view.zones && <Zones leds={leds} screen={screen} />}
        {view.flow && <DataFlow runs={runs} />}
        <ShownDots editor={editor} />
        {selection.map((led) => (
          <Mark
            key={led.key}
            led={led}
            screen={screen}
            fill={colorAt(led, colors)}
            opacity={selection.length > 6 ? 0.08 : 0.35}
          />
        ))}
        {hoveredLed && <Mark led={hoveredLed} screen={screen} fill={colorAt(hoveredLed, colors)} opacity={0.6} />}
        <Numbers editor={editor} />
        {view.flow && <Ends leds={leds} />}
        {main && view.zones && <ResizeHandles led={main} screen={screen} />}
        {box && (
          <rect {...box} fill="#fff" fillOpacity={0.08} stroke="#fff" strokeWidth={0.4} strokeDasharray="1.5 1" />
        )}
      </svg>
      <LiveTag editor={editor} />
    </div>
  );
}

/** All LEDs in data order as one bar. With live colours, the lower half shows the computed ones. */
export function DataStrip({ editor }: { readonly editor: Editor }) {
  const { leds, hovered, selected, setHovered } = editor;
  const { colors, fromDevice } = useShownColors(editor);
  const indexAt = (event: { clientX: number; currentTarget: Element }) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return Math.min(leds.length - 1, Math.max(0, Math.floor(((event.clientX - left) / width) * leds.length)));
  };
  return (
    <svg
      viewBox={`0 0 ${Math.max(1, leds.length)} 12`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Alle LEDs in der Reihenfolge des Datensignals"
      className="h-[34px] w-full cursor-pointer touch-pan-y"
      onPointerMove={(event) => leds.length > 0 && setHovered(indexAt(event))}
      onPointerLeave={() => setHovered(null)}
      onPointerDown={(event) => leds.length > 0 && editor.select([indexAt(event)])}
    >
      {leds.map((led) => {
        const marked = led.index === hovered || selected.includes(led.index);
        return (
          <g key={led.key}>
            <rect x={led.index} y={2.6} width={0.84} height={9.4} fill={colorAt(led, colors)} />
            {fromDevice && editor.colors && (
              <rect x={led.index} y={8} width={0.84} height={4} fill={colorAt(led, editor.colors)} />
            )}
            {marked && <rect x={led.index} width={0.84} height={2} fill="#fff" />}
          </g>
        );
      })}
    </svg>
  );
}
