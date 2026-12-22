import { describe, expect, it } from "vitest";
import { checkLayout, coverage } from "./checks";
import { detectSides, importAsNewSetup, importIntoSetup, matchesSetup } from "./detect";
import { countDifferences, exportLayout, parseLayout, sameZones } from "./exchange";
import hyperhdr from "./fixtures-hyperhdr-142.json";
import { compileLayout, createLayout, updateSampling } from "./layout";
import { applyRebuild, describeChanges, setManualZones } from "./rebuild";
import {
  checkSetup,
  createFromTemplate,
  defaultScreen,
  moveSegment,
  resizeCentered,
  resizeScreen,
  splitSegment,
  totalLeds,
  updateSegment,
} from "./setup";
import type { Setup, Workspace } from "./types";
import { createWorkspace } from "./workspace";

const uShape = () => createFromTemplate("u", "Test", defaultScreen());

function segmentAt(setup: Setup, index: number) {
  const segment = setup.segments[index];
  if (!segment) throw new Error(`no segment ${index}`);
  return segment;
}

function importReal() {
  const parsed = parseLayout(JSON.stringify(hyperhdr));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.zones;
}

describe("the layout that runs on the real installation", () => {
  it("survives import and export unchanged", () => {
    const setup = uShape();
    const layout = importIntoSetup(setup, importReal(), "Import");
    if (!layout) throw new Error("the counts differ");
    const exported = JSON.parse(exportLayout(compileLayout(setup, layout))) as typeof hyperhdr;
    const plain = hyperhdr.map(({ hmin, hmax, vmin, vmax, group }) => ({ hmin, hmax, vmin, vmax, group }));
    expect(exported).toEqual(plain);
  });

  it("fits the default setup, but not a rewired one", () => {
    expect(matchesSetup(uShape(), importReal())).toBe(true);
    const setup = uShape();
    const flipped = { ...setup, segments: setup.segments.map((s) => ({ ...s, reversed: !s.reversed })) };
    expect(matchesSetup(flipped, importReal())).toBe(false);
  });

  it("is recognised as bottom, left, right", () => {
    const sides = detectSides(importReal());
    const expected = [...Array(48).fill("bottom"), ...Array(47).fill("left"), ...Array(47).fill("right")];
    expect(sides).toEqual(expected);
  });

  it("yields a plausible setup of its own", () => {
    const { setup, layout } = importAsNewSetup(uShape(), importReal(), "Import");
    expect(setup.segments.map((s) => [s.side, s.count, s.reversed])).toEqual([
      ["bottom", 48, true],
      ["left", 47, true],
      ["right", 47, false],
    ]);
    const left = segmentAt(setup, 1);
    expect(left.position).toBeLessThan(-15);
    expect(left.position + left.length).toBeGreaterThan(setup.screen.height + 15);
    expect(layout.sampling[left.id]?.mode).toBe("precise");
    expect(layout.sampling[left.id]?.depth).toBeCloseTo(5, 1);
  });
});

describe("generator", () => {
  it("orders the U-shape like the strip runs", () => {
    const setup = uShape();
    const leds = compileLayout(setup, createLayout(setup, "x"));
    expect(leds).toHaveLength(142);
    expect(leds.map((led) => led.index)).toEqual(leds.map((_, index) => index));
    expect(leds[0]?.hmin).toBeGreaterThan(leds[47]?.hmin ?? 1);
    expect(leds[48]?.side).toBe("left");
    expect(leds[48]?.y).toBeGreaterThan(leds[94]?.y ?? 0);
    expect(leds[95]?.side).toBe("right");
    expect(leds[95]?.y).toBeLessThan(leds[141]?.y ?? 0);
  });

  it.each(["precise", "vibe", "zones"] as const)("keeps every %s zone inside the picture", (mode) => {
    const setup = createFromTemplate("frame", "x", defaultScreen());
    const leds = compileLayout(setup, createLayout(setup, "x", mode));
    const problems = checkLayout(leds, leds.length).filter((c) => c.level === "error" || c.level === "warning");
    expect(problems).toEqual([]);
  });

  it("gives overhanging LEDs the nearest edge zone and can switch them off", () => {
    const setup = uShape();
    const layout = createLayout(setup, "x");
    const lowest = compileLayout(setup, layout)[48];
    expect(lowest).toMatchObject({ overhang: true, vmax: 1, disabled: false });
    const off = compileLayout(setup, { ...layout, overhangOff: true });
    expect(off.filter((led) => led.disabled).every((led) => led.overhang)).toBe(true);
    expect(off).toHaveLength(142);
  });

  it("shares fixed zones between LEDs", () => {
    const setup = uShape();
    const layout = updateSampling(createLayout(setup, "x", "zones"), [segmentAt(setup, 0)], { zoneNumber: 6 });
    const bottom = compileLayout(setup, layout).slice(0, 48);
    expect(new Set(bottom.map((led) => led.hmin)).size).toBe(6);
  });

  it("drops imported zones only where the sampling changes", () => {
    const setup = uShape();
    const layout = importIntoSetup(setup, importReal(), "x");
    if (!layout) throw new Error("the counts differ");
    const next = updateSampling(layout, [segmentAt(setup, 0)], { depth: 20 });
    const leds = compileLayout(setup, next);
    expect(leds[0]?.vmin).toBe(0.8);
    expect(leds[60]).toMatchObject({ vmin: hyperhdr[60]?.vmin, vmax: hyperhdr[60]?.vmax });
  });

  it("skips missing LEDs but keeps counting switched-off ones", () => {
    const setup = uShape();
    const changed = {
      ...setup,
      segments: setup.segments.map((s, i) => (i === 0 ? { ...s, missing: [0, 1], off: [5] } : s)),
    };
    const leds = compileLayout(changed, createLayout(changed, "x"));
    expect(leds).toHaveLength(140);
    expect(leds.filter((led) => led.disabled)).toHaveLength(1);
  });
});

describe("parseLayout", () => {
  it("reads HyperHDR configurations and the old scan format", () => {
    expect(parseLayout('{"leds":[{"hmin":0,"hmax":1,"vmin":0,"vmax":1}]}')).toMatchObject({ ok: true });
    const scan = '{"hscan":{"minimum":0,"maximum":0.5},"vscan":{"minimum":0,"maximum":1},"index":1}';
    const other = '{"hscan":{"minimum":0.5,"maximum":1},"vscan":{"minimum":0,"maximum":1},"index":0}';
    expect(parseLayout(`[${scan},${other}]`)).toMatchObject({ ok: true, zones: [{ hmin: 0.5 }, { hmin: 0 }] });
  });

  it.each(["", "{}", "[]", "[1]", '[{"hmin":0}]', '[{"hmin":"0","hmax":1,"vmin":0,"vmax":1}]'])(
    "rejects %s",
    (text) => {
      expect(parseLayout(text).ok).toBe(false);
    },
  );

  it("names everything it does not take over", () => {
    const result = parseLayout('[{"hmin":0,"hmax":2,"vmin":0,"vmax":1,"group":3,"colorOrder":"rgb"}]');
    expect(result.ok && result.notes).toHaveLength(3);
  });
});

describe("checks", () => {
  it("reports a wrong count, bad values and gaps", () => {
    const setup = uShape();
    let layout = createLayout(setup, "x");
    const leds = compileLayout(setup, layout);
    expect(checkLayout(leds, 150)[0]?.level).toBe("error");
    layout = setManualZones(layout, {
      [leds[20]?.key ?? ""]: { hmin: 0.9, hmax: 1.2, vmin: 0.9, vmax: 1 },
      [leds[21]?.key ?? ""]: { hmin: 0.5, hmax: 0.4, vmin: 0.9, vmax: 1 },
    });
    const checks = checkLayout(compileLayout(setup, layout), 142);
    expect(checks.filter((c) => c.level === "error").map((c) => c.leds)).toEqual([[20], [21]]);
    expect(checks.some((c) => c.level === "warning")).toBe(true);
  });

  it("measures the covered area", () => {
    const setup = uShape();
    const share = coverage(compileLayout(setup, createLayout(setup, "x")));
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.25);
  });
});

describe("setup", () => {
  it("derives the third value", () => {
    const segment = segmentAt(uShape(), 0);
    expect(updateSegment(segment, { count: 60 }).length).toBe(250);
    expect(updateSegment({ ...segment, computed: "count" }, { length: 100 }).count).toBe(24);
    expect(updateSegment({ ...segment, computed: "density" }, { length: 100 }).density).toBe(48);
  });

  it("grows to both ends", () => {
    const segment = segmentAt(uShape(), 0);
    expect(resizeCentered(segment, { count: 60 }).position).toBeCloseTo(segment.position - 25);
  });

  it("splits without moving a single LED", () => {
    const setup = uShape();
    const split = splitSegment(setup, segmentAt(setup, 0), 20);
    const positions = (s: Setup) => compileLayout(s, createLayout(s, "x")).map((led) => Math.round(led.x * 100));
    expect(split.segments).toHaveLength(4);
    expect(positions(split)).toEqual(positions(setup));
  });

  it("keeps the overhang when the screen grows", () => {
    const setup = uShape();
    const bigger = resizeScreen(setup, { width: 320, height: 180, ratio: "16:9" });
    const segment = segmentAt(bigger, 1);
    expect(segment.position + segment.length / 2).toBeCloseTo(90);
  });

  it("finds overlaps, missing outputs and duplicate pins", () => {
    const setup = uShape();
    const broken = {
      ...setup,
      outputs: setup.outputs.map((output) => ({ ...output, gpio: 16 })),
      segments: setup.segments.map((s, i) => (i === 1 ? { ...s, side: "right" as const, outputId: null } : s)),
    };
    expect(checkSetup(setup).filter((c) => c.level === "error")).toEqual([]);
    expect(checkSetup(broken).filter((c) => c.level === "error")).toHaveLength(3);
  });

  it("moves a segment to another output", () => {
    const setup = uShape();
    const moved = moveSegment(setup, "missing", "o1");
    expect(moved).toBe(setup);
    const id = segmentAt(setup, 2).id;
    const wired = moveSegment(setup, id, "o1", segmentAt(setup, 0).id);
    expect(compileLayout(wired, createLayout(wired, "x"))[0]?.side).toBe("right");
  });
});

describe("rebuild", () => {
  function prepare(): { workspace: Workspace; after: Setup } {
    const base = createWorkspace();
    const setup = base.setups[0];
    const layout = setup && importIntoSetup(setup, importReal(), "Import");
    if (!setup || !layout) throw new Error("no setup");
    const after = {
      ...setup,
      segments: setup.segments.map((s, i) => (i === 0 ? updateSegment(s, { count: 60 }) : s)),
    };
    return { workspace: { ...base, layouts: [...base.layouts, layout] }, after };
  }

  it("keeps the zones of untouched segments and recomputes the rest", () => {
    const { workspace, after } = prepare();
    const next = applyRebuild(workspace, after, {});
    const layout = next.layouts[2];
    if (!layout) throw new Error("no layout");
    expect(totalLeds(after)).toBe(154);
    expect(Object.keys(layout.imported)).toHaveLength(94);
    expect(compileLayout(after, layout)).toHaveLength(154);
    expect(describeChanges(workspace.setups[0] as Setup, after).map((row) => row.name)).toEqual([
      "LEDs gesamt",
      "Unten",
    ]);
  });

  it("archives the old state together with its setup", () => {
    const { workspace, after } = prepare();
    const id = workspace.layouts[2]?.id ?? "";
    const next = applyRebuild(workspace, after, { [id]: "copy" });
    expect(next.setups).toHaveLength(2);
    const archive = next.setups[1];
    const copy = next.layouts.find((layout) => layout.setupId === archive?.id);
    if (!archive || !copy) throw new Error("no archive");
    expect(compileLayout(archive, copy)[0]).toMatchObject({ hmin: hyperhdr[0]?.hmin });
    expect(next.layouts.find((layout) => layout.id === id)?.imported).toEqual({});
  });
});

describe("comparing with the running layout", () => {
  it("ignores rounding, but sees moved and switched-off LEDs", () => {
    const zones = importReal();
    const nudge = (delta: number) => zones.map((zone, i) => (i === 3 ? { ...zone, hmin: zone.hmin + delta } : zone));
    expect(sameZones(zones, nudge(1e-9))).toBe(true);
    expect(countDifferences(zones, nudge(0.001))).toBe(1);
    expect(
      countDifferences(zones, [...zones.slice(0, -1), { ...zones[141], disabled: true } as (typeof zones)[0]]),
    ).toBe(1);
    expect(sameZones(zones, zones.slice(1))).toBe(false);
  });
});
