import { describe, expect, it } from "vitest";
import { skills } from "../../src/config/build";
import { skillPose, waveHeight, waveLaunchDistance } from "../../src/player/SkillPose";
import { shionActionLayout, shionAttackGrip } from "../../src/player/ShionFrames";
import { swordGeometry } from "../../src/weapons/SwordGeometry";
import type { SkillController } from "../../src/skills/SkillController";

const right = { x: 1, y: 0 };
function motion(id: "dash" | "spin" | "wave", time: number, aim = right, character: Parameters<typeof skillPose>[3] = "rin") {
  const cast: NonNullable<SkillController["cast"]> = {
    id, time, aim, level: 0, origin: { x: 0, y: 0 }, fired: false, instance: 1, seen: new Set(),
  };
  return skillPose(cast, aim, Infinity, character);
}

describe("角色 E 主动技能动作", () => {
  it("八向突进都在前摇后送剑，保持起手朝向", () => {
    for (let i = 0; i < 8; i++) {
      const aim = { x: Math.cos(i * Math.PI / 4), y: Math.sin(i * Math.PI / 4) };
      const draw = motion("dash", 0, aim)!;
      const thrust = motion("dash", skills.dash.timing[0] + 0.04, aim)!;
      expect(draw.pose.column).toBe(0);
      expect(thrust.pose).toMatchObject({ direction: i, column: 1, dash: true });
      expect(thrust.blade).toEqual(aim);
      expect(thrust.pose.forward).toBeGreaterThan(draw.pose.forward);
    }
  });

  it("回旋斩生效时人物和剑同向转满一周，收招还原", () => {
    const [wind, active, tail] = skills.spin.timing;
    for (let i = 0; i <= 8; i++) {
      const { pose, blade } = motion("spin", wind + active * i / 8)!;
      expect(pose.direction).toBe((7 + i) % 8);
      expect(blade.x).toBeCloseTo(Math.cos((i - 1) * Math.PI / 4));
      expect(blade.y).toBeCloseTo(Math.sin((i - 1) * Math.PI / 4));
    }
    expect(motion("spin", wind + active + tail)).toBeUndefined();
  });

  it("超载只在释放瞬间举剑", () => {
    expect(skillPose(undefined, right, 0)?.pose.column).toBe(0);
    expect(skillPose(undefined, right, 0.22)?.pose.column).toBe(4);
    expect(skillPose(undefined, right, 0.45)).toBeUndefined();
  });

  it("月牙横斩八向均从一侧挥过锁定方向并在另一侧收势", () => {
    const [wind, active] = skills.wave.timing;
    for (let i = 0; i < 8; i++) {
      const aim = { x: Math.cos(i * Math.PI / 4), y: Math.sin(i * Math.PI / 4) };
      const cross = (t: number) => {
        const { blade } = motion("wave", t, aim)!;
        return aim.x * blade.y - aim.y * blade.x;
      };
      expect(cross(wind / 2) * cross(wind + active)).toBeLessThan(0);
      expect(motion("wave", wind, aim)).toMatchObject({ blade: aim, pose: { direction: i, column: 1 } });
    }
  });
});

it("aligns Shion's crescent launch to her own sword grip and aim", () => {
  const [wind] = skills.wave.timing;
  const pose = motion("wave", wind, right, "shion")!.pose;
  const grip = shionAttackGrip(false, 1);
  const { size, displaySize, footX, footY } = shionActionLayout;
  const swordReach = (swordGeometry.tip - swordGeometry.grip) * swordGeometry.width;

  expect(pose.shift!.y + (grip.y - footY) * displaySize / size + waveHeight + 8 - pose.lift).toBeCloseTo(0);
  expect(waveLaunchDistance(right, "shion")).toBeCloseTo(
    pose.forward + (grip.x - footX) * displaySize / size + swordReach,
  );
  expect(waveLaunchDistance(right, "shion")).not.toBeCloseTo(waveLaunchDistance(right));
});
