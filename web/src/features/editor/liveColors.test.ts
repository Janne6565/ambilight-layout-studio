import { describe, expect, it, vi } from "vitest";
import { createLiveColors, toColors } from "./liveColors";

class FakeSource extends EventTarget {
  static readonly CLOSED = 2;
  static last: FakeSource;
  readyState = 1;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn();
  constructor() {
    super();
    FakeSource.last = this;
  }
}

describe("live colours", () => {
  it("groups channel values and drops an incomplete rest", () => {
    expect(toColors([1, 2, 3, 4, 5, 6, 7])).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
  });

  it("keeps the colours when paused, but not after a problem", () => {
    vi.stubGlobal("EventSource", FakeSource);
    const store = createLiveColors();
    const listener = vi.fn();
    store.subscribe(listener);
    const stop = store.connect();
    const source = FakeSource.last;
    source.onmessage?.(new MessageEvent("message", { data: "[1,2,3]" }));
    source.onerror?.();
    stop();
    expect(source.close).toHaveBeenCalled();
    expect(store.get()).toEqual({ colors: [[1, 2, 3]], problem: null });
    source.dispatchEvent(new MessageEvent("problem", { data: '"weg"' }));
    expect(store.get()).toEqual({ colors: null, problem: "weg" });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
