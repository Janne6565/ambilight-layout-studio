import type { Led } from "@/domain/types";
import { viewBoxFor } from "@/features/shared/StripParts";
import { Backdrop, Dots, Glow, Rails, Zones, zoneRect } from "@/features/shared/WallParts";
import { Segmented } from "@/ui/Segmented";
import type { Compare, CompareSide } from "./useCompareLogic";

export const TINTS = { A: "#ffbd8a", B: "#8fbfff" } as const;
export type SideName = keyof typeof TINTS;

const PICTURE_OPACITY = 0.6;

interface ComparePaneProps {
  readonly compare: Compare;
  readonly name: SideName;
  readonly side: CompareSide;
  /** Laid over this one with dashed outlines. */
  readonly over?: readonly Led[];
  readonly onPick: (id: string) => void;
}

export function ComparePane({ compare, name, side, over, onPick }: ComparePaneProps) {
  const { screen, picture, runs, layouts, hovered, hover, leave } = compare;
  const { leds, colors } = side;
  const marked = hovered === null ? undefined : leds[hovered];
  const options = layouts.map((layout) => ({ value: layout.id, text: layout.name || "Ohne Namen" }));
  return (
    <section
      aria-label={`Layout ${name}`}
      className="flex min-h-[340px] min-w-0 flex-[1_1_420px] flex-col gap-1 overflow-hidden rounded-[28px] bg-[#18171a] p-4 phone:flex-[1_1_100%]"
    >
      <div className="relative z-1 flex items-center gap-2.5">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full font-bold text-ground"
          style={{ background: TINTS[name] }}
        >
          {name}
        </span>
        <Segmented
          label={`Layout ${name} wählen`}
          options={options}
          value={side.layout.id}
          onChange={onPick}
          className="min-w-0 bg-sheet *:px-4"
        />
      </div>
      <div className="relative min-h-[260px] flex-1">
        <svg
          viewBox={viewBoxFor(screen, leds)}
          role="img"
          aria-label={`Leinwand mit Layout ${name}`}
          onPointerMove={hover}
          onPointerLeave={leave}
          className="absolute inset-0 size-full overflow-visible"
        >
          <Glow leds={leds} colors={colors} />
          <Backdrop screen={screen} picture={picture.picture} opacity={PICTURE_OPACITY} />
          <Zones leds={leds} screen={screen} />
          {over && <Zones leds={over} screen={screen} second />}
          <Rails runs={runs} />
          <Dots leds={leds} colors={colors} />
          {marked && (
            <g fill="none" stroke={TINTS[name]} strokeWidth={1} strokeLinejoin="round">
              <rect {...zoneRect(marked, screen)} />
              <circle cx={marked.x} cy={marked.y} r={3} />
            </g>
          )}
        </svg>
      </div>
    </section>
  );
}
