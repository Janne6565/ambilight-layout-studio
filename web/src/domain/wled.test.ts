import { describe, expect, it } from "vitest";
import { checkLayout } from "./checks";
import { compileLayout, createLayout } from "./layout";
import { createFromTemplate, defaultScreen } from "./setup";
import { compareOutputs, summarizeOutputs, wantedOutputs } from "./wled";

const setup = createFromTemplate("u", "Leinwand", defaultScreen());
const wired = [
  { gpio: 16, count: 95, reversed: false },
  { gpio: 17, count: 47, reversed: true },
];

describe("WLED outputs", () => {
  it("follow from the setup, without unused ones", () => {
    const outputs = [...setup.outputs, { id: "o3", gpio: 18, reversed: false }];
    expect(wantedOutputs({ ...setup, outputs })).toEqual(wired);
    expect(summarizeOutputs(wired)).toBe("142 LEDs an 2 Ausgängen");
  });

  it("do not count missing LEDs", () => {
    const segments = setup.segments.map((s) => (s.side === "right" ? { ...s, missing: [0, 1] } : s));
    expect(wantedOutputs({ ...setup, segments })[1]?.count).toBe(45);
  });

  it("are compared in order", () => {
    const texts = (have: typeof wired) => compareOutputs(wired, have).map((row) => row.differences.join(" "));
    expect(texts(wired)).toEqual(["", ""]);
    expect(texts([{ gpio: 16, count: 100, reversed: true }])).toEqual(["−5 LEDs Richtung", "fehlt"]);
    expect(texts([...wired.toReversed(), { gpio: 5, count: 1, reversed: false }])).toEqual([
      "GPIO +48 LEDs Richtung",
      "GPIO −48 LEDs Richtung",
      "entfällt",
    ]);
  });

  it("matter for a layout even if the count is right", () => {
    const leds = compileLayout(setup, createLayout(setup, "Test"));
    expect(checkLayout(leds, 142)[0]?.level).toBe("ok");
    expect(checkLayout(leds, 142, false)[0]).toMatchObject({ level: "warning", wled: true });
    expect(checkLayout(leds, 100, false)[0]).toMatchObject({ level: "error", wled: true });
  });
});
