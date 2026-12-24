import { describe, expect, it } from "vitest";
import { ActionButtons, initialFacing, movementFacing, normalize } from "../src/core/inputState";

describe("input state", () => {
  it("tracks keyboard and mouse edges independently for the same action", () => {
    const buttons = new ActionButtons();
    buttons.set("attack", true, "J");
    buttons.sample();
    buttons.set("attack", true, "mouse");
    buttons.set("attack", false, "J");
    expect(buttons.sample().attack).toEqual({ held: true, pressed: true, released: false });
    buttons.set("attack", false, "mouse");
    expect(buttons.sample().attack.released).toBe(true);
  });

  it("keeps diagonal movement at unit speed", () => {
    const move = normalize(-1, 1);
    expect(move.x).toBeCloseTo(-Math.SQRT1_2);
    expect(move.y).toBeCloseTo(Math.SQRT1_2);
    expect(Math.hypot(move.x, move.y)).toBeCloseTo(1);
  });

  it("松开 D 后保留右向，斜向输入和相反按键抵消后保留最后有效方向", () => {
    const right = movementFacing(normalize(1, 0), initialFacing);
    expect(movementFacing(normalize(0, 0), right)).toEqual({ x: 1, y: 0 });
    const diagonal = movementFacing(normalize(-1, -1), right);
    expect(diagonal.x).toBeCloseTo(-Math.SQRT1_2);
    expect(diagonal.y).toBeCloseTo(-Math.SQRT1_2);
    expect(movementFacing(normalize(1 - 1, 0), diagonal)).toEqual(diagonal);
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
