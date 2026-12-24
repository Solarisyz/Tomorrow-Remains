import { describe, expect, it } from "vitest";
import { RunCycle } from "../src/player/RunCycle";

describe("run cycle", () => {
  it("advances by distance across frame rates and wraps after both steps", () => {
    const run = new RunCycle();
    const frames = Array.from({ length: 6 }, (_, i) => run.advance(i ? 17 : 3, true, i * 66));
    expect(frames).toEqual([0, 1, 2, 3, 4, 5]);
    expect(run.advance(16, true, 400)).toBe(0);
    const other = new RunCycle();
    expect(other.advance(88, true, 330)).toBe(5);
  });

  it("holds between physics steps but idles at a wall and resets on release", () => {
    const run = new RunCycle();
    expect(run.advance(0, true, 0)).toBeUndefined();
    expect(run.lift).toBe(0);
    expect(run.advance(40, true, 150)).toBe(2);
    expect(run.advance(0, true, 158)).toBe(2);
    expect(run.advance(0, true, 200)).toBeUndefined();
    expect(run.advance(4, true, 216)).toBe(0);
    expect(run.lift).toBeGreaterThan(0.9);
    expect(run.advance(4, false, 232)).toBeUndefined();
    expect(run.lift).toBe(0);
  });
});
