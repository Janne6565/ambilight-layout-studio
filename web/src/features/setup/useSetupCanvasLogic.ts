import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { resizeSegment, snapPosition } from "@/domain/drag";
import { isHorizontal, type Point } from "@/domain/geometry";
import type { SetupLed } from "@/domain/setup";
import type { Segment, Side } from "@/domain/types";
import { svgPoint } from "@/features/shared/StripParts";
import type { SetupEditor } from "./useSetupLogic";

const REACH = 5;
const DRAG_START = 0.8;

export interface Guide {
  readonly side: Side;
  readonly at: number;
}

interface Drag {
  readonly part: "whole" | "start" | "end";
  readonly from: Point;
  readonly base: Segment;
  /** LED under the pointer, marked if the pointer does not move. */
  readonly led: SetupLed | null;
}

const alongOf = (side: Side, point: Point) => (isHorizontal(side) ? point.x : point.y);
const range = (a: number, b: number) =>
  Array.from({ length: Math.abs(a - b) + 1 }, (_, index) => Math.min(a, b) + index);

export function useSetupCanvasLogic(editor: SetupEditor) {
  const { draft, leds, segment, view, marked } = editor;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const dragNumber = useRef(0);
  const [guide, setGuide] = useState<Guide | null>(null);

  const pointOf = (event: PointerEvent) => (svgRef.current ? svgPoint(svgRef.current, event) : { x: 0, y: 0 });

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const from = pointOf(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    moved.current = false;
    dragNumber.current += 1;
    const grip = event.target instanceof SVGElement ? event.target.dataset.grip : undefined;
    if (grip && segment) {
      drag.current = { part: grip === "start" ? "start" : "end", from, base: segment, led: null };
      return;
    }
    const distance = (led: SetupLed) => Math.hypot(led.x - from.x, led.y - from.y);
    const [led] = leds.filter((l) => distance(l) < REACH).sort((a, b) => distance(a) - distance(b));
    const base = led && draft.segments.find((s) => s.id === led.segmentId);
    if (!led || !base) return editor.pick(null);
    const wasSelected = base.id === segment?.id;
    if (!wasSelected) editor.pick(base.id);
    drag.current = { part: "whole", from, base, led: wasSelected ? led : null };
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const current = drag.current;
    if (!current) return;
    const point = pointOf(event);
    const { base, part, from } = current;
    const shift = alongOf(base.side, point) - alongOf(base.side, from);
    if (!moved.current && Math.abs(shift) < DRAG_START) return;
    moved.current = true;
    const tag = `drag${dragNumber.current}`;
    if (part === "whole") {
      const target = base.position + shift;
      const snapped = view.snap ? snapPosition(draft, base, target) : { position: target, guide: null };
      setGuide(snapped.guide === null ? null : { side: base.side, at: snapped.guide });
      editor.changeSegment(base.id, { position: snapped.position }, tag);
      return;
    }
    const at = (part === "start" ? base.position : base.position + base.length) + shift;
    const resized = resizeSegment(draft, base, part, at, view.snap);
    setGuide(resized.guide === null ? null : { side: base.side, at: resized.guide });
    const { count, length, density, position } = resized.segment;
    // From the base, so that marks survive a strip that was short for a moment.
    editor.changeSegment(base.id, { count, length, density, position, missing: base.missing, off: base.off }, tag);
  };

  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const current = drag.current;
    drag.current = null;
    setGuide(null);
    if (!current?.led || moved.current) return;
    const { k } = current.led;
    const last = marked.at(-1);
    if (event.shiftKey && last !== undefined) editor.setMarked([...new Set([...marked, ...range(last, k)])]);
    else if (event.ctrlKey || event.metaKey) {
      editor.setMarked(marked.includes(k) ? marked.filter((other) => other !== k) : [...marked, k]);
    } else editor.setMarked([k]);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") editor.pick(null);
    const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!direction || !segment) return;
    event.preventDefault();
    editor.changeSegment(segment.id, { position: segment.position + direction * (event.shiftKey ? 10 : 1) }, "nudge");
  };

  const handlers = { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown };
  return { svgRef, guide, handlers };
}
