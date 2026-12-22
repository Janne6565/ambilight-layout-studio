import { leds, plural } from "./format";
import { outputRows } from "./setup";
import type { Setup } from "./types";

/** An output as WLED knows it. */
export interface WledOutput {
  readonly gpio: number;
  readonly count: number;
  readonly reversed: boolean;
}

export interface OutputComparison {
  readonly number: number;
  readonly want: WledOutput | undefined;
  readonly have: WledOutput | undefined;
  /** What differs. Empty if both sides are the same. */
  readonly differences: readonly string[];
}

/** What WLED has to be set to for this setup. It cannot have outputs without LEDs. */
export const wantedOutputs = (setup: Setup): WledOutput[] =>
  outputRows(setup)
    .filter((row) => row.count > 0)
    .map(({ output, count }) => ({ gpio: output.gpio, count, reversed: output.reversed }));

export const outputText = ({ gpio, count, reversed }: WledOutput) =>
  `GPIO ${gpio}, ${leds(count)}${reversed ? ", umgekehrt" : ""}`;

function differencesOf(want: WledOutput | undefined, have: WledOutput | undefined): string[] {
  if (!want) return ["entfällt"];
  if (!have) return ["fehlt"];
  const differences: string[] = [];
  const more = want.count - have.count;
  if (want.gpio !== have.gpio) differences.push("GPIO");
  if (more !== 0) differences.push(`${more > 0 ? "+" : "−"}${leds(Math.abs(more))}`);
  if (want.reversed !== have.reversed) differences.push("Richtung");
  return differences;
}

/** Compares output by output. The order counts, because it decides which LED gets which number. */
export function compareOutputs(want: readonly WledOutput[], have: readonly WledOutput[]): OutputComparison[] {
  return Array.from({ length: Math.max(want.length, have.length) }, (_, index) => ({
    number: index + 1,
    want: want[index],
    have: have[index],
    differences: differencesOf(want[index], have[index]),
  }));
}

export function summarizeOutputs(outputs: readonly WledOutput[]): string {
  const total = outputs.reduce((sum, output) => sum + output.count, 0);
  return `${leds(total)} an ${plural(outputs.length, "Ausgang", "Ausgängen")}`;
}
