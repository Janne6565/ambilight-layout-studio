import { expect, it } from "vitest";
import { resizeSegment, snapPosition } from "./drag";
import { createFromTemplate, defaultScreen } from "./setup";

const setup = createFromTemplate("u", "x", defaultScreen());
const segment = setup.segments[1];
if (!segment) throw new Error("no segment");

it("snaps to the picture edge and to the centre", () => {
  expect(snapPosition(setup, segment, 1.2)).toEqual({ position: 0, guide: 0 });
  const centered = (setup.screen.height - segment.length) / 2;
  expect(snapPosition(setup, segment, centered + 1)).toEqual({ position: centered, guide: 70 });
  expect(snapPosition(setup, segment, 20)).toEqual({ position: 20, guide: null });
});

it("cuts to whole LEDs and keeps the other end in place", () => {
  const end = segment.position + segment.length;
  const result = resizeSegment(setup, segment, "start", end - 101, false).segment;
  expect(result.count).toBe(24);
  expect(result.position + result.length).toBeCloseTo(end);
  const free = resizeSegment(setup, { ...segment, computed: "density" }, "end", segment.position + 101, false).segment;
  expect(free).toMatchObject({ count: 47, length: 101 });
});
