import type { Screen, Side } from "./types";

/** Distance between the picture edge and the drawn strip, in cm. */
export const STRIP_DISTANCE = 8;

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const round4 = (value: number) => Number(value.toFixed(4)) || 0;

export const isHorizontal = (side: Side) => side === "bottom" || side === "top";
export const edgeLength = (screen: Screen, side: Side) => (isHorizontal(side) ? screen.width : screen.height);

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Point `along` cm along a side and `distance` cm away from the picture. */
export function pointAt(screen: Screen, side: Side, along: number, distance: number): Point {
  switch (side) {
    case "bottom":
      return { x: along, y: screen.height + distance };
    case "top":
      return { x: along, y: -distance };
    case "left":
      return { x: -distance, y: along };
    case "right":
      return { x: screen.width + distance, y: along };
  }
}

export interface SideText {
  readonly name: string;
  /** Names of the two ends, left or upper one first. */
  readonly start: string;
  readonly end: string;
  readonly forward: string;
  readonly backward: string;
}

export const SIDE_TEXT: Readonly<Record<Side, SideText>> = {
  bottom: { name: "Unten", start: "links", end: "rechts", forward: "links → rechts", backward: "rechts → links" },
  left: { name: "Links", start: "oben", end: "unten", forward: "oben → unten", backward: "unten → oben" },
  top: { name: "Oben", start: "links", end: "rechts", forward: "links → rechts", backward: "rechts → links" },
  right: { name: "Rechts", start: "oben", end: "unten", forward: "oben → unten", backward: "unten → oben" },
};

export const directionText = (side: Side, reversed: boolean) =>
  reversed ? SIDE_TEXT[side].backward : SIDE_TEXT[side].forward;
