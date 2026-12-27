import { expect, it, vi } from "vitest";
import { CombatController } from "../../src/combat/CombatController";
import { DamageResolver } from "../../src/combat/DamageResolver";
import { dodgeFactor } from "../../src/combat/Dodge";
import { ActionButtons } from "../../src/core/inputState";
import type { GameplayAction, Point } from "../../src/core/contracts";
import { Health } from "../../src/core/Health";
import { flashThrust } from "../../src/weapons/longswordAttacks";
import { attackPose, flashPose, fromFlash } from "../../src/player/AttackPose";

const zero = { x: 0, y: 0 }, right = { x: 1, y: 0 }, up = { x: 0, y: -1 };

function setup() {
  const c = new CombatController(undefined, undefined, new DamageResolver(() => 0.99));
  c.run.slots[0] = { id: "wave", level: 1, total: 0, remaining: 0 };
  c.run.slots[1] = { id: "spin", level: 1, total: 0, remaining: 0 };
  const keys = new ActionButtons();
  const hp = new Health(1000);
  const target = { id: "foe", position: { x: 60, y: 0 }, get health() { return hp.state; },
    takeDamage: hp.takeDamage.bind(hp), knockback: vi.fn() };
  function step(dt: number, button?: GameplayAction, point: Point = right, move: Point = zero) {
    if (button) keys.set(button, true);
    c.update(dt, { aim: up, move, pointerWorld: point, buttons: keys.sample() }, zero, [target]);
    if (button) keys.set(button, false);
  }
  return { c, step, target };
}

it.each([30, 60, 120, 144])("闪避起步快、收势慢，%i Hz 下完整位移一致", fps => {
  let distance = 0;
  for (let i = 0; i < fps; i++) distance += 260 * dodgeFactor(i / fps, 1 / fps) / fps;
  expect(distance).toBeCloseTo(146.25);
  expect(dodgeFactor(0, 1 / fps)).toBeGreaterThan(dodgeFactor(0.3, 1 / fps));
});

it("闪避中接剑锁定点击方向，先后命中闪袭、上挑、下劈，不重复扣血", () => {
  const { c, step, target } = setup();
  step(0, "dodge");
  step(0.05, "attack");
  step(0.19, undefined, up);
  expect(c.bufferedAction).toBe("attack");
  expect(c.state).toBe("dodging");
  step(0.01, undefined, up);
  expect(c.isInvulnerable).toBe(false);
  expect(c.attack).toBe(flashThrust);
  expect(c.facing).toEqual(right);
  step(0.07, "attack"); step(0.04); step(0.1);
  expect(c.comboIndex).toBe(2);
  step(0.2, "attack"); step(0.19);
  expect(c.comboIndex).toBe(3);
  step(0.3); step(0.42, "attack");
  expect(c.comboIndex).toBe(3);
  step(0.1);
  expect(c.attack?.id).toBe("thrust_1");
  expect(target.health.current).toBe(895);
  expect(target.knockback).toHaveBeenCalledTimes(2);
});

it("完美闪避接闪袭，原有免伤精确到期，后续攻击可以打断", () => {
  const { c, step } = setup();
  step(0, "dodge"); step(0.1);
  expect(c.evadeContact()).toBe("perfect");
  step(0.175, "attack");
  expect(c.flashing).toBe(true);
  expect(c.perfectProgress).toBeCloseTo(0.5);
  expect(c.evadeContact()).toBe("immune");
  expect(c.stagger(up)).toBe(false);
  step(0.175);
  expect(c.perfectProgress).toBeUndefined();
  expect(c.evadeContact()).toBe("exposed");
  expect(c.stagger(up)).toBe(true);
  expect(c.flashing).toBe(false);
});

it("预输入 Q 接 E，转向不改变请求，已发射的月牙保留，空挥不扣额外冷却", () => {
  const { c, step } = setup();
  step(0, "attack");
  step(0.15, "skill1", up);
  expect(c.run.slots[0]?.remaining).toBe(0);
  step(0.1);
  expect(c.skills.cast?.aim).toEqual(up);
  step(0.07, "skill2");
  expect(c.skills.cast?.id).toBe("wave");
  step(0.08, undefined, up);
  expect(c.skills.cast?.id).toBe("spin");
  expect(c.skills.cast?.aim).toEqual(right);
  expect(c.skills.bolts).toHaveLength(1);
  step(0.31, "attack");
  step(0.04);
  expect(c.attack?.id).toBe("thrust_1");
});

it("预输入闪避覆盖技能，按下时的位移方向被保留，受击清除预输入", () => {
  const { c, step } = setup();
  step(0, "attack"); step(0.16, "skill1");
  step(0.03, "dodge", right, up);
  step(0.06, "skill2", right, right);
  expect(c.dodgeDirection).toEqual(up);
  expect(c.run.slots.every(s => !s?.remaining)).toBe(true);
  step(0.45); step(0, "attack"); step(0.16, "dodge");
  expect(c.stagger(up)).toBe(true);
  step(0.3);
  expect(c.state).toBe("idle");
});

it("闪袭从压身收剑到跨步出刺，收势回到移动", () => {
  const pose = (t: number) => flashPose(t, 0.065, 0.19, 0.36);
  expect(pose(0)?.lift).toBeLessThan(0);
  expect(pose(0.12)?.forward).toBeGreaterThan(15);
  expect(pose(0.12)?.lift).toBeGreaterThan(4);
  expect(pose(0.36)).toBeUndefined();
});

it("破阵八向收剑从同一握点起步，下劈生效前平滑衔接原蓄力姿势", () => {
  for (let i = 0; i < 8; i++) {
    const aim = { x: Math.cos(i * Math.PI / 4), y: Math.sin(i * Math.PI / 4) };
    const from = flashPose(0.21, 0.065, 0.19, 0.36)!;
    const to = attackPose(3, 0.14, 0.28, 0.46, 0.82, aim)!;
    expect(fromFlash(from, to, 0, aim)).toMatchObject(from);
    const mid = fromFlash(from, to, 0.3, aim);
    expect(mid.forward).toBeCloseTo((from.forward + to.forward) / 2);
    expect(fromFlash(from, to, 0.6, aim)).toEqual(to);
  }
});

it("训练重置中断施法，清除弹道、延迟追击和未执行的缓存", () => {
  const { c, step, target } = setup();
  c.run.slots[0] = { id: "gravity", level: 3, mutation: "a", total: 0, remaining: 0 };
  step(0,"skill1");
  step(0.17,"attack");
  expect(c.skills.zones.pending).toHaveLength(3);
  expect(c.bufferedAction).toBe("attack");
  const hp = target.health.current;
  c.resetTraining(up);
  expect(c.state).toBe("idle");
  expect(c.skills.needsTargets).toBe(false);
  expect(c.run.slots[0]?.remaining).toBe(0);
  step(2);
  expect(target.health.current).toBe(hp);
  expect(c.bufferedAction).toBeUndefined();

  step(0,"dodge");
  step(0.03,"skill2");
  expect(c.evadeContact()).toBe("perfect");
  c.resetTraining(up);
  expect(c.evadeContact()).toBe("exposed");
  step(0.4);
  expect(c.state).toBe("idle");
  step(0,"attack"); step(0.15,"attack"); c.resetTraining(up);
  step(0.33);
  expect(c.attack).toBeUndefined();
  expect(c.bufferRemaining).toBe(0);
  c.run.slots[0] = { id: "wave", level: 1, total: 0, remaining: 0 };
  step(0,"skill1"); step(0.12);
  expect(c.skills.bolts.length).toBe(1);
  c.resetTraining(up);
  expect(c.skills.bolts.length).toBe(0);
});
