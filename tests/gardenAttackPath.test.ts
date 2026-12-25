import { describe, expect, it } from "vitest";
import { gardenCenter } from "../src/config/skyGarden";
import { attackContact, attackPathPoint, clipGardenAttack } from "../src/levels/gardenAttackPath";

describe("空中庭院攻击路径", () => {
  it("在身体碰到障碍的位置截停，并保留开阔路线的全部行程", () => {
    const origin = gardenCenter([1, 1]);
    const direction = { x: 1, y: 0 };
    const blocked = clipGardenAttack([".....", "..C..", "....."], origin, direction, 150, 12);
    const open = clipGardenAttack([".....", ".....", "....."], origin, direction, 150, 12);
    expect(attackPathPoint(blocked, blocked.length)).toEqual({ x: origin.x + 17, y: origin.y });
    expect(open.length).toBe(150);
  });

  it("斜向拐角会按方形身体截停，贴墙平行或离开时可以继续移动", () => {
    const tiles = [".....", "..C..", "....."];
    const origin = gardenCenter([1, 0]);
    const diagonal = clipGardenAttack(tiles, origin, { x: Math.SQRT1_2, y: Math.SQRT1_2 }, 150, 12);
    expect(diagonal.length).toBeCloseTo(17 * Math.SQRT2);

    const contact = { ...gardenCenter([1, 1]), x: origin.x + 17 };
    expect(clipGardenAttack(tiles, contact, { x: 0, y: -1 }, 29, 12).length).toBe(29);
    expect(clipGardenAttack(tiles, contact, { x: -1, y: 0 }, 40, 12).length).toBe(40);
  });

  it("扫过本次更新内的路段，并在预警终点的命中端帽后停止", () => {
    const origin = gardenCenter([1, 1]);
    const path = clipGardenAttack([".....", ".....", "....."], origin, { x: 1, y: 0 }, 42, 12);
    expect(attackContact(path, 0, 42, { x: origin.x + 20, y: origin.y + 22 }, 22))
      .toEqual({ x: origin.x + 20, y: origin.y });
    expect(attackContact(path, 0, 42, { x: origin.x + 65, y: origin.y }, 22)).toBeUndefined();
    expect(attackContact(path, 30, 42, origin, 22)).toBeUndefined();
  });
});
