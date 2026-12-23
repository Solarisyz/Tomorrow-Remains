import { describe, expect, it } from "vitest";
import { ActionButtons, normalize } from "../src/core/inputState";

describe("input state", () => {
  it("keeps diagonal movement at unit speed", () => {
    const move = normalize(-1, 1);
    expect(move.x).toBeCloseTo(-Math.SQRT1_2);
    expect(move.y).toBeCloseTo(Math.SQRT1_2);
    expect(Math.hypot(move.x, move.y)).toBeCloseTo(1);
  });

  it("keeps the previous aim when the pointer is on the aim origin", () => {
    expect(normalize(0, 0, { x: 0, y: -1 })).toEqual({ x: 0, y: -1 });
  });

  it("captures a full tap between snapshots and clears only the edges on sample", () => {
    const actions = new ActionButtons();
    actions.set("attack", true);
    actions.set("attack", false);
    actions.set("skill2", true);
    const first = actions.sample();
    expect(first.attack).toEqual({ held: false, pressed: true, released: true });
    expect(first.skill2).toEqual({ held: true, pressed: true, released: false });
    actions.set("skill2", true);
    expect(actions.sample().skill2).toEqual({ held: true, pressed: false, released: false });
    actions.reset();
    expect(actions.sample().skill2).toEqual({ held: false, pressed: false, released: false });
  });
});
