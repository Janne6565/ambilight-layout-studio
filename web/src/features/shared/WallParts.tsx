import { memo } from "react";
import { zoneKey } from "@/domain/checks";
import type { Led, Screen } from "@/domain/types";
import { type Color, cssColor, type Picture } from "@/features/editor/picture";
import { Rail, type Run } from "./StripParts";

const NEUTRAL = "#8b9197";
const OFF = "#3a393d";

export const zoneRect = (led: Led, screen: Screen) => ({
  x: led.hmin * screen.width,
  y: led.vmin * screen.height,
  width: Math.max(0, (led.hmax - led.hmin) * screen.width),
  height: Math.max(0, (led.vmax - led.vmin) * screen.height),
});

export const colorAt = (led: Led, colors: readonly Color[] | null) => {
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
      <rect {...size} rx={4} fill="#1c1b1e" />
      {picture && (
        <image
          href={picture.url}
          {...size}
          preserveAspectRatio="none"
          opacity={opacity}
          style={{ clipPath: "inset(0 round 4px)" }}
        />
      )}
    </>
  );
});

interface ZonesProps {
  readonly leds: readonly Led[];
  readonly screen: Screen;
  /** Dashed blue outlines, to lay a second layout over the first. */
  readonly second?: boolean;
}

/** Every distinct zone once, fainter when many overlap. */
export const Zones = memo(function Zones({ leds, screen, second }: ZonesProps) {
  const active = leds.filter((led) => !led.disabled);
  const unique = [...new Map(active.map((led) => [zoneKey(led), led])).values()];
  const area = unique.reduce((sum, led) => sum + (led.hmax - led.hmin) * (led.vmax - led.vmin), 0);
  const dense = area > 2;
  const style = second
    ? { fill: "none", stroke: "#8fbfff", strokeWidth: 0.7, strokeOpacity: dense ? 0.35 : 0.5, strokeDasharray: "2 1.4" }
    : {
        fill: "#fff",
        fillOpacity: dense ? 0.01 : 0.07,
        stroke: "#fff",
        strokeOpacity: dense ? 0.22 : 0.5,
        strokeWidth: 0.35,
      };
  return (
    <g {...style}>
      {unique.map((led) => (
        <rect key={led.key} {...zoneRect(led, screen)} />
      ))}
    </g>
  );
});

interface LightsProps {
  readonly leds: readonly Led[];
  readonly colors: readonly Color[] | null;
}

/** The light that the strip throws on the wall. */
export const Glow = memo(function Glow({ leds, colors }: LightsProps) {
  return (
    <>
      <defs>
        <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation={11} />
        </filter>
      </defs>
      <g filter="url(#glow)" opacity={0.62} pointerEvents="none">
        {leds
          .filter((led) => !led.disabled)
          .map((led) => (
            <circle key={led.key} cx={led.x} cy={led.y} r={13} fill={colorAt(led, colors)} />
          ))}
      </g>
    </>
  );
});

export const Dots = memo(function Dots({ leds, colors }: LightsProps) {
  return leds.map((led) => <circle key={led.key} cx={led.x} cy={led.y} r={1.65} fill={colorAt(led, colors)} />);
});

export const Rails = ({ runs }: { readonly runs: readonly Run[] }) =>
  runs.map((run) => <Rail key={run.key} from={run.first} to={run.last} />);
