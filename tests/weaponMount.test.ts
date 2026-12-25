import type Phaser from "phaser";
import { expect, it } from "vitest";
import { WeaponMount } from "../src/weapons/WeaponMount";
import { attackPose } from "../src/player/AttackPose";
import { longswordAttacks } from "../src/weapons/longswordAttacks";

function createMount() {
  const sprite = {
    depth: 0, rotation: 0, x: 0, y: 0, originX: 0, displayWidth: 0,
    setOrigin(x: number) { this.originX = x; return this; },
    setDisplaySize(width: number) { this.displayWidth = width; return this; },
    setDepth(depth: number) { this.depth = depth; return this; },
    setPosition(x: number, y: number) { this.x = x; this.y = y; },
    setRotation(angle: number) { this.rotation = angle; },
  };
  const scene = { add: { image: () => sprite } } as unknown as Phaser.Scene;
  return new WeaponMount(scene, 21);
}

it("八方向三连击全程跟手，背向时始终在角色后层", () => {
  const weapon = createMount();
  const origin = { x: 0, y: 0 };
  for (const [x, y] of [[0,-1], [1,-1], [1,0], [1,1], [0,1], [-1,1], [-1,0], [-1,-1]]) {
    const facing = { x: x / Math.hypot(x, y), y: y / Math.hypot(x, y) };
    longswordAttacks.forEach(({ activeStart, activeEnd, totalDuration }, index) => {
      for (const t of [0, activeStart, (activeStart + activeEnd) / 2, activeEnd, totalDuration]) {
        const pose = attackPose(index + 1, t, activeStart, activeEnd, totalDuration, facing);
        const grip = { x: 50 + t, y: 30 - t };
        weapon.update(origin, facing, grip, pose);
        const sprite = weapon.sprite;
        expect([sprite.x, sprite.y]).toEqual([grip.x, grip.y]);
        if (y < 0 || index === 0) expect(sprite.rotation).toBeCloseTo(Math.atan2(y, x));
        if (y < 0) expect(sprite.depth).toBeLessThan(2);
        if (y >= 0) expect(sprite.depth).toBeGreaterThan(2);
      }
    });
  }
});

it("正面上挑与下劈举剑始终在前层，剑尖偏向脸侧后回正", () => {
  const weapon = createMount();
  const down = { x: 0, y: 1 };
  for (const [stage, swing, column] of [[2, 0.52, 3], [2, 1, 3], [3, 0, 4], [3, 0.7, 5]]) {
    const pose = attackPose(stage, 10 + swing * 100, 10, 110, 200);
    expect(pose?.column).toBe(column);
    weapon.update(down, down, down, pose);
    expect(weapon.sprite.depth).toBeGreaterThan(2);
    if (column === 5) expect(weapon.tip.x).toBeCloseTo(down.x);
    else expect(weapon.tip.x).toBeGreaterThan(down.x + 35);
  }
});

it("剑尖随握点与剑身方向同步更新", () => {
  const weapon = createMount();
  for (const y of [-1, 1]) {
    weapon.update({ x: 0, y: 0 }, { x: 0, y }, { x: 60, y: 120 });
    expect(weapon.tip.x).toBeCloseTo(60);
    expect(weapon.tip.y).toBeCloseTo(120 + y * 46.48);
  }
});

it.each([[-1, 0], [1, 0], [-1, 1], [1, 1]])("朝向 (%i,%i) 上挑至 45°，连续接下劈，落地后保持水平", (x, y) => {
  const weapon = createMount();
  const facing = { x, y };
  const poseAt = (stage: number, t: number) => {
    const a = longswordAttacks[stage - 1];
    return attackPose(stage, t, a.activeStart, a.activeEnd, a.totalDuration, facing);
  };
  const angleAt = (stage: number, t: number) => {
    weapon.update(facing, facing, facing, poseAt(stage, t));
    const { rotation } = weapon.sprite;
    expect(Math.sign(Math.cos(rotation))).toBe(x);
    return Math.asin(-Math.sin(rotation)) * 180 / Math.PI;
  };
  const [, rise, chop] = longswordAttacks;
  const end = poseAt(2, rise.totalDuration - 0.001);
  expect(end).toEqual(poseAt(2, rise.combo![0]));
  expect(end).toEqual(poseAt(3, 0));
  expect(angleAt(2, rise.activeStart)).toBeCloseTo(y ? -45 : 0);
  expect(angleAt(2, rise.activeEnd)).toBeCloseTo(45);
  expect(angleAt(3, 0)).toBeCloseTo(45);
  expect(angleAt(3, chop.activeStart)).toBeCloseTo(45);
  const landing = chop.activeStart + (chop.activeEnd - chop.activeStart) * 0.6;
  expect(angleAt(3, landing)).toBeCloseTo(0);
  expect(angleAt(3, chop.totalDuration - 0.1)).toBeCloseTo(0);
  for (const [stage, start, stop] of [[2, rise.activeStart, rise.activeEnd], [3, chop.activeStart, landing]]) {
    let prev = angleAt(stage, start);
    for (let step = 1; step <= 20; step++) {
      const angle = angleAt(stage, start + (stop - start) * step / 20);
      const delta = (angle - prev) * (stage === 2 ? 1 : -1);
      expect(delta).toBeGreaterThanOrEqual(-1e-8);
      expect(delta).toBeLessThan(stage === 2 && y ? 7 : 3.5);
      prev = angle;
    }
  }
});

it("同一人物帧内，三段剑身角度均随瞄准角同步偏转", () => {
  const weapon = createMount();
  for (let i = 0; i < 8; i++) {
    for (const stage of [1, 2, 3]) {
      const rotation = (offset: number) => {
        const angle = i * Math.PI / 4 + offset;
        const aim = { x: Math.cos(angle), y: Math.sin(angle) };
        const pose = attackPose(stage, 0.15, 0.1, 0.2, 0.4, aim);
        weapon.update(aim, aim, aim, pose);
        return weapon.sprite.rotation;
      };
      const start = rotation(0);
      for (const offset of [-0.32, 0.32]) {
        const delta = rotation(offset) - start;
        expect(Math.atan2(Math.sin(delta), Math.cos(delta))).toBeCloseTo(offset, 9);
      }
    }
  }
});
