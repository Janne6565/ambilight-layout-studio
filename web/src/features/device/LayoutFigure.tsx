import type { Led, Screen } from "@/domain/types";
import { viewBoxFor } from "@/features/shared/StripParts";
import { Zones } from "@/features/shared/WallParts";

interface LayoutFigureProps {
  readonly title: string;
  readonly name: string;
  readonly leds: readonly Led[];
  readonly screen: Screen;
  /** Highlighted, because they read the picture differently. */
  readonly changed?: ReadonlySet<Led>;
}

/** Small picture of a layout: its zones and which LEDs change. */
export function LayoutFigure({ title, name, leds, screen, changed }: LayoutFigureProps) {
  return (
    <figure className="min-w-0 rounded-3xl bg-well p-3.5">
      <figcaption className="flex justify-between gap-2 font-semibold">
        <span className="font-medium text-muted">{title}</span>
        <span className="truncate">{name}</span>
      </figcaption>
      <svg viewBox={viewBoxFor(screen, leds, { x: 16, y: 24 })} aria-hidden className="block h-[210px] w-full">
        <rect width={screen.width} height={screen.height} rx={4} fill="#2b2a2e" />
        <Zones leds={leds} screen={screen} />
        {leds.map((led) => (
          <circle
            key={led.key}
            cx={led.x}
            cy={led.y}
            r={changed?.has(led) ? 1.7 : 1.5}
            fill={led.disabled ? "#45444a" : changed?.has(led) ? "#ffbd8a" : "#a9a5a1"}
          />
        ))}
      </svg>
    </figure>
  );
}
