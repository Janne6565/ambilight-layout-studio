import { expect, it } from "vitest";
import { pushHistory, redoHistory, startHistory, undoHistory } from "./useHistory";

it("undoes and redoes", () => {
  let state = pushHistory(startHistory(1), 2, null, 0);
  state = undoHistory(state);
  expect(state.present).toBe(1);
  expect(redoHistory(state).present).toBe(2);
  expect(pushHistory(state, 3, null, 0).future).toEqual([]);
});

it("merges quick changes with the same tag into one step", () => {
  let state = pushHistory(startHistory(1), 2, "depth", 0);
  state = pushHistory(state, 3, "depth", 500);
  expect(undoHistory(state).present).toBe(1);
  state = pushHistory(state, 4, "depth", 5000);
  expect(undoHistory(state).present).toBe(3);
});

it("keeps a slow drag as one step", () => {
  const state = pushHistory(pushHistory(startHistory(1), 2, "drag1", 0), 3, "drag1", 60_000);
  expect(undoHistory(state).present).toBe(1);
});
