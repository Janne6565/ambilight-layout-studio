import { expect, it } from "vitest";
import { isEqual } from "./equal";

it("ignores the key order but nothing else", () => {
  expect(isEqual({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
  expect(isEqual({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
  expect(isEqual({ a: null }, { a: {} })).toBe(false);
  expect(isEqual([], {})).toBe(false);
  expect(isEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
});
