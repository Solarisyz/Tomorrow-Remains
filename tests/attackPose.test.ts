import { expect, it } from "vitest";
import { attackFrame, attackPose } from "../src/player/AttackPose";
import { longswordAttacks } from "../src/weapons/longswordAttacks";

it("八方向动作的握点和脚底都在帧内", () => {
  for (let dir = 0; dir < 8; dir++) {
    for (let col = 0; col < 6; col++) {
      const frame = attackFrame(dir, col);
      expect(frame.hand.x).toBeGreaterThan(0);
      expect(frame.hand.x).toBeLessThan(frame.width);
      expect(frame.hand.y).toBeGreaterThan(0);
      expect(frame.hand.y).toBeLessThan(frame.height);
      expect(frame.originX).toBeGreaterThan(0);
      expect(frame.originX).toBeLessThan(1);
      expect(frame.originY).toBeGreaterThan(0);
      expect(frame.originY).toBeLessThan(1);
    }
  }
});

it.each([1, 2, 3])("第 %i 段从蓄力切换到发力，收招和取消不保留攻击姿势", stage => {
  const { activeStart, activeEnd, totalDuration } = longswordAttacks[stage - 1];
  const at = (time: number, index = stage) =>
    attackPose(index, time, activeStart, activeEnd, totalDuration);
  expect(at(activeStart)?.column).toBe(stage * 2 - 2);
  expect(at(activeEnd)?.column).toBe(stage * 2 - 1);
  expect(at(activeEnd)?.forward).toBeGreaterThan(at(activeStart)!.forward);
  expect(at(totalDuration)).toBeUndefined();
  expect(at(activeEnd, 0)).toBeUndefined();
});
