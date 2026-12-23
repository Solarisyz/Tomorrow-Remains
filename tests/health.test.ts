import { describe, expect, it } from "vitest";
import { GameEvents } from "../src/core/GameEvents";
import { Health } from "../src/core/Health";

describe("training damage", () => {
  it("clamps overkill and reports defeat only on the hit that drains health", () => {
    const health = new Health(120);
    expect(health.takeDamage({ amount: 37 }).applied).toBe(37);
    expect(health.takeDamage({ amount: 120 })).toEqual({
      applied: 83, defeated: true, health: { current: 0, max: 120 },
    });
    expect(health.takeDamage({ amount: 1 })).toEqual({
      applied: 0, defeated: false, health: { current: 0, max: 120 },
    });
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])("ignores invalid damage %s", (amount) => {
    const health = new Health(120);
    expect(health.takeDamage({ amount })).toEqual({
      applied: 0, defeated: false, health: { current: 120, max: 120 },
    });
  });

  it("unsubscribes an event listener when its scene shuts down", () => {
    const events = new GameEvents();
    const received: boolean[] = [];
    const unsubscribe = events.on("pause:changed", (paused) => received.push(paused));
    events.emit("pause:changed", true);
    unsubscribe();
    events.emit("pause:changed", false);
    expect(received).toEqual([true]);
  });
});
