import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { clamp, type Point, round4 } from "@/domain/geometry";
import type { Led, Zone } from "@/domain/types";
import { svgPoint } from "@/features/shared/StripParts";
import type { Editor } from "./useEditorLogic";

export type Corner = "tl" | "tr" | "bl" | "br";

/** Distances in cm. */
const LED_REACH = 5;
const DRAG_START = 0.8;
const MIN_ZONE = 0.004;

export interface Box extends Point {
  readonly width: number;
  readonly height: number;
}

type Drag =
  | { readonly kind: "move"; readonly from: Point; readonly base: readonly Led[]; readonly hit: number }
  | { readonly kind: "resize"; readonly from: Point; readonly base: readonly Led[]; readonly corner: Corner }
  | { readonly kind: "box"; readonly from: Point; readonly keep: readonly number[] };

const isAdding = (event: PointerEvent) => event.shiftKey || event.ctrlKey || event.metaKey;

function movedZone(led: Led, dx: number, dy: number): Zone {
  return {
    hmin: round4(led.hmin + dx),
    hmax: round4(led.hmax + dx),
    vmin: round4(led.vmin + dy),
    vmax: round4(led.vmax + dy),
  };
}

export function resizedZone(led: Zone, corner: Corner, dx: number, dy: number): Zone {
  const { hmin, hmax, vmin, vmax } = led;
  const zone = { hmin, hmax, vmin, vmax };
  if (corner.endsWith("l")) zone.hmin = round4(clamp(hmin + dx, 0, Math.max(0, hmax - MIN_ZONE)));
  else zone.hmax = round4(clamp(hmax + dx, Math.min(1, hmin + MIN_ZONE), 1));
  if (corner.startsWith("t")) zone.vmin = round4(clamp(vmin + dy, 0, Math.max(0, vmax - MIN_ZONE)));
  else zone.vmax = round4(clamp(vmax + dy, Math.min(1, vmin + MIN_ZONE), 1));
  return zone;
}

/** Limits a shift so that all zones move together and none leaves the picture. */
export function limitShift(zones: readonly Zone[], dx: number, dy: number): [number, number] {
  let x = dx;
  let y = dy;
  for (const zone of zones) {
    x = clamp(x, Math.min(0, -zone.hmin), Math.max(0, 1 - zone.hmax));
    y = clamp(y, Math.min(0, -zone.vmin), Math.max(0, 1 - zone.vmax));
  }
  return [x, y];
}

export function useCanvasLogic(editor: Editor) {
  const { leds, selected, selection, view, setup } = editor;
  const { width, height } = setup.screen;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const dragNumber = useRef(0);
  const [box, setBox] = useState<Box | null>(null);

  const pointOf = (event: PointerEvent) => (svgRef.current ? svgPoint(svgRef.current, event) : { x: 0, y: 0 });

  /** The LED under the pointer: its dot, or else the smallest zone there. */
  const hitTest = (point: Point): { index: number; dot: boolean } | null => {
    const inside = point.x > 0 && point.x < width && point.y > 0 && point.y < height;
    const distance = (led: Led) => Math.hypot(led.x - point.x, led.y - point.y);
    if (!inside) {
      const [nearest] = leds.filter((led) => distance(led) < LED_REACH).sort((a, b) => distance(a) - distance(b));
      return nearest ? { index: nearest.index, dot: true } : null;
    }
    if (!view.zones) return null;
    const h = point.x / width;
    const v = point.y / height;
    const area = (led: Led) => Math.round((led.hmax - led.hmin) * (led.vmax - led.vmin) * 2000);
    const [best] = leds
      .filter((led) => !led.disabled && h >= led.hmin && h <= led.hmax && v >= led.vmin && v <= led.vmax)
      .sort((a, b) => area(a) - area(b) || distance(a) - distance(b));
    return best ? { index: best.index, dot: false } : null;
  };

  const start = (next: Drag) => {
    drag.current = next;
    moved.current = false;
    dragNumber.current += 1;
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const from = pointOf(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    const corner = event.target instanceof SVGElement ? event.target.dataset.corner : undefined;
    if (corner) return start({ kind: "resize", from, base: selection, corner: corner as Corner });
    const hit = hitTest(from);
    const adding = isAdding(event) || view.multi;
    if (!hit) return start({ kind: "box", from, keep: adding ? selected : [] });
    if (!adding && !hit.dot && selected.includes(hit.index)) {
      return start({ kind: "move", from, base: selection, hit: hit.index });
    }
    if (!adding) return editor.select([hit.index]);
    const { index } = hit;
    editor.select(selected.includes(index) ? selected.filter((i) => i !== index) : [...selected, index]);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const point = pointOf(event);
    const current = drag.current;
    if (!current) {
      if (event.pointerType !== "touch") editor.setHovered(hitTest(point)?.index ?? null);
      return;
    }
    const dx = point.x - current.from.x;
    const dy = point.y - current.from.y;
    if (!moved.current && Math.hypot(dx, dy) < DRAG_START) return;
    moved.current = true;
    if (current.kind === "box") {
      const { x, y } = current.from;
      setBox({ x: Math.min(x, point.x), y: Math.min(y, point.y), width: Math.abs(dx), height: Math.abs(dy) });
      return;
    }
    const [h, v] =
      current.kind === "move" ? limitShift(current.base, dx / width, dy / height) : [dx / width, dy / height];
    const zones = current.base.map((led) => [
      led.key,
      current.kind === "move" ? movedZone(led, h, v) : resizedZone(led, current.corner, h, v),
    ]);
    editor.setZones(Object.fromEntries(zones), `drag${dragNumber.current}`);
  };

  const onPointerUp = () => {
    const current = drag.current;
    drag.current = null;
    if (current?.kind === "move" && !moved.current) editor.select([current.hit]);
    if (current?.kind !== "box") return;
    const inside = box
      ? leds.filter(
          (led) => led.x >= box.x && led.x <= box.x + box.width && led.y >= box.y && led.y <= box.y + box.height,
        )
      : [];
    editor.select([...current.keep, ...inside.map((led) => led.index)]);
    setBox(null);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") editor.select([]);
    const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    editor.step(direction === 1 ? 1 : -1);
  };

  const onPointerLeave = () => editor.setHovered(null);
  const handlers = {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    onPointerLeave,
    onKeyDown,
  };
  return { svgRef, box, handlers };
}
