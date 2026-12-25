import { describe, expect, it } from "vitest";
import { gardenAttackFacing, gardenFacingVector, gardenMovementFacing } from "../src/enemies/gardenFacing";

describe("空中庭院异种朝向", () => {
  it("停步和贴墙微小位移保留上一次朝向", () => {
    expect(gardenMovementFacing({ x: 0, y: 0 }, "up")).toBe("up");
    expect(gardenMovementFacing({ x: 0.04, y: 0.12 }, "left")).toBe("left");
  });

  it("绕角时跨过斜角缓冲区再换轴", () => {
    expect(gardenMovementFacing({ x: 1, y: -1.08 }, "right")).toBe("right");
    expect(gardenMovementFacing({ x: 1, y: -1.30 }, "right")).toBe("up");
    expect(gardenMovementFacing({ x: 1.08, y: -1 }, "up")).toBe("up");
    expect(gardenMovementFacing({ x: 1.30, y: -1 }, "up")).toBe("right");
    expect(gardenMovementFacing({ x: -2, y: 0 }, "right")).toBe("left");
  });

  it("攻击以锁定向量独立选取一个方向", () => {
    expect(gardenAttackFacing(gardenFacingVector.down)).toBe("down");
    expect(gardenAttackFacing(gardenFacingVector.up)).toBe("up");
    expect(gardenAttackFacing({ x: -0.7, y: -0.7 })).toBe("left");
    expect(gardenAttackFacing({ x: 0.9, y: 0.2 })).toBe("right");
  });
});
