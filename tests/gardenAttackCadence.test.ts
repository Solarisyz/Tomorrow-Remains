import { describe, expect, it } from "vitest";
import { GardenAttackCadence } from "../src/enemies/GardenAttackCadence";

describe("空中庭院同群出招", () => {
  it("同时约束起手时点和不同长度蓄力的预计出手时点", () => {
    const cadence = new GardenAttackCadence();
    expect(cadence.request("b", 0, 0)).toBe(true);
    expect(cadence.request("s", 0, 239)).toBe(false);
    expect(cadence.request("s", 0, 339)).toBe(false);
    expect(cadence.request("s", 0, 340)).toBe(true);
    expect(cadence.request("d", 0, 689)).toBe(false);
    expect(cadence.request("d", 0, 690)).toBe(true);
  });

  it("分组独立调度，同时保留跨组鸣铃花的同类间隔", () => {
    const cadence = new GardenAttackCadence();
    expect(cadence.request("b", 0, 50)).toBe(true);
    expect(cadence.request("s", 1, 50)).toBe(true);
    expect(cadence.request("b", 2, 449)).toBe(false);
    expect(cadence.request("b", 2, 450)).toBe(true);
  });
});
