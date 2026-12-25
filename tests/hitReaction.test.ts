import { expect, it } from "vitest";
import { CombatController } from "../src/combat/CombatController";
import { combatConfig } from "../src/config/combat";
import { ActionButtons } from "../src/core/inputState";
import { knockbackSpeed, hitDirection, hitFrame, hitPose } from "../src/player/HitReaction";

const origin = { x: 190, y: 240 }, facing = { x: 0, y: -1 };

it("按敌人来向选八向，后仰位移与来向相反", () => {
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const aim = hitDirection(origin, { x: 190 + 80 * Math.cos(angle), y: 240 + 80 * Math.sin(angle) }, facing);
    const pose = hitPose(aim, 0.11)!;
    expect(pose.frame).toBe(i);
    expect(pose.dx * aim.x + pose.dy * aim.y).toBeLessThan(0);
    expect(hitFrame(i, pose.column).flip).toBe(i >= 3 && i <= 5);
  }
  expect(hitDirection(origin, origin, facing)).toEqual(facing);
});

it("受击、后仰、屈膝、恢复由时间驱动", () => {
  expect(hitPose(facing, 0)).toMatchObject({ column: 0, weight: 0 });
  expect(hitPose(facing, 0.11)).toMatchObject({ column: 1, weight: 1 });
  expect(hitPose(facing, 0.25)?.column).toBe(2);
  expect(hitPose(facing, 0.339)?.weight).toBeLessThan(0.001);
  expect(hitPose(facing, 0.34)).toBeUndefined();
});

it("十五帧握点和支点都在透明图集内，镜像复用同一帧", () => {
  const keys = new Set<string>();
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 3; j++) {
      const f = hitFrame(i, j);
      keys.add(f.key);
      expect(f.x + f.width).toBeLessThanOrEqual(971);
      expect(f.y + f.height).toBeLessThanOrEqual(1619);
      for (const v of [f.originX, f.originY, f.hand.x / f.width, f.hand.y / f.height]) {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(1);
      }
      if (f.flip) expect(f.key).toBe(hitFrame((12 - i) % 8, j).key);
    }
  }
  expect(keys.size).toBe(15);
});

it.each([30, 60, 120, 144])("物理步频 %i 下逐步减速，击退总距离不变", fps => {
  const dt = 1 / fps;
  let distance = 0, previous = Infinity;
  for (let i = 0; i < fps; i++) {
    const speed = knockbackSpeed(i * dt, dt);
    expect(speed).toBeGreaterThanOrEqual(0);
    expect(speed).toBeLessThanOrEqual(previous);
    distance += dt * speed;
    previous = speed;
  }
  expect(distance).toBeCloseTo(combatConfig.knockbackDistance, 8);
  expect(combatConfig.knockbackDuration).toBeLessThan(combatConfig.hitStun);
});

function fixture() {
  const c = new CombatController();
  c.run.slots[0] = { id: "wave", level: 1, remaining: 0, total: 0 };
  const buttons = new ActionButtons();
  function update(dt: number, action?: "attack" | "skill1" | "dodge") {
    for (const name of ["attack", "skill1", "dodge"] as const) buttons.set(name, name === action);
    c.update(dt, { move: facing, aim: facing, pointerWorld: null, buttons: buttons.sample() }, origin, []);
  }
  return { c, update };
}

it("硬直中断连击、清除缓存，忽略硬直内按下的技能和闪避", () => {
  const { c, update } = fixture();
  update(0, "attack");
  update(0.12);
  update(0.06, "attack");
  expect(c.bufferRemaining).toBeGreaterThan(0);
  expect(c.stagger(facing)).toBe(true);
  expect(c.stagger(facing)).toBe(false);
  expect(c.bufferRemaining).toBe(0);
  update(0.1, "skill1");
  update(0.1, "dodge");
  update(0.07, "attack");
  expect(c.state).toBe("stunned");
  expect(c.run.slots[0]?.remaining).toBe(0);
  update(0.01);
  expect(c.state).toBe("idle");
  update(0.01, "attack");
  expect(c.comboIndex).toBe(1);
});

it("无敌阶段不受硬直，闪避结束前的非无敌阶段可以被打断", () => {
  const { c, update } = fixture();
  update(0, "dodge");
  expect(c.stagger(facing)).toBe(false);
  update(combatConfig.invulnerableTime + 0.01);
  expect(c.stagger(facing)).toBe(true);
  expect(c.dodgeDirection).toBeUndefined();
});

it("受伤只打断当前技能，已发射月牙和冷却继续推进", () => {
  const { c, update } = fixture();
  update(0, "skill1");
  update(0.12);
  const before = c.skills.bolts[0].distance;
  const cooldown = c.run.slots[0]!.remaining;
  c.stagger(facing);
  update(0.06);
  expect(c.skills.cast).toBeUndefined();
  expect(c.skills.bolts[0].distance).toBeGreaterThan(before);
  expect(c.run.slots[0]!.remaining).toBeCloseTo(cooldown - 0.06);
  const pose = hitPose(facing, combatConfig.hitStun + 0.03);
  expect(pose?.column).toBe(2);
  expect(pose?.recovery).toBeCloseTo(0.5);
});
