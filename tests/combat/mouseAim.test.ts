import { expect, it } from "vitest";
import { frameDirection } from "../../src/player/Facing";
import { CombatController } from "../../src/combat/CombatController";
import { ActionButtons, actionFacing } from "../../src/core/inputState";
import type { GameplayAction, InputSnapshot, Point } from "../../src/core/contracts";

const origin = { x: 400, y: 230 };
const right = { x: 1, y: 0 };
const left = { x: 200, y: 230 };
const above = { x: 400, y: 30 };
const below = { x: 400, y: 430 };

function setup(continuous = false) {
  const c = new CombatController(undefined, undefined, undefined, continuous);
  const b = new ActionButtons();
  function step(dt: number, pointerWorld: Point | null, action?: GameplayAction,
    actionPoints?: InputSnapshot["actionPoints"]) {
    for (const key of ["attack", "skill1", "skill2", "dodge"] as const) b.set(key, key === action);
    c.update(dt, { aim: right, move: right, pointerWorld, actionPoints, buttons: b.sample() }, origin, []);
  }
  return { c, step };
}

it("世界坐标连续瞄准，仅动画选择最近八向，指针重合或缺失时使用移动方向", () => {
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const aim = actionFacing(origin, { x: 400 + 150 * Math.cos(angle + 0.2), y: 230 + 150 * Math.sin(angle + 0.2) }, right);
    expect(aim.x).toBeCloseTo(Math.cos(angle + 0.2), 10);
    expect(aim.y).toBeCloseTo(Math.sin(angle + 0.2), 10);
    expect(frameDirection(aim)).toBe(i);
  }
  expect(actionFacing(origin, null, right)).toEqual(right);
  expect(actionFacing(origin, origin, right)).toEqual(right);
});

it("移动不跟鼠标，点击和缓存分别锁定按下时的方向，收招恢复移动朝向", () => {
  const { c, step } = setup();
  step(0, above);
  expect(c.facing).toEqual(right);
  step(0, below, "attack", { attack: left });
  step(0.12, above);
  expect(c.facing).toEqual({ x: -1, y: 0 });
  step(0.08, above, "attack");
  step(0.08, below);
  expect(c.comboIndex).toBe(2);
  expect(c.facing).toEqual({ x: 0, y: -1 });
  step(0.8, below);
  expect(c.facing).toEqual(right);
});

it("长按下一段重新瞄准，训练营 J 沿移动方向", () => {
  const { c, step } = setup(true);
  step(0, above, "attack");
  step(0.2, left, "attack");
  expect(c.facing).toEqual({ x: 0, y: -1 });
  step(0.3, left, "attack");
  expect(c.comboIndex).toBe(2);
  expect(c.facing).toEqual({ x: -1, y: 0 });
  const training = setup();
  training.step(0, left, "attack", { attack: null });
  expect(training.c.facing).toEqual(right);
});

it.each(["dash", "spin", "wave", "boost"] as const)("%s 在施放时锁向，冷却拒绝不改变朝向", id => {
  const { c, step } = setup();
  c.run.slots[1] = { id, level: 1, remaining: 0, total: 0 };
  step(0, left, "skill2", { skill2: below });
  step(0.12, above);
  expect(c.skills.lastAim).toEqual({ x: 0, y: 1 });
  if (id !== "boost") expect(c.skills.cast?.aim).toEqual(c.skills.lastAim);
  if (id === "wave") expect(c.skills.bolts[0].cast.aim).toEqual(c.skills.lastAim);
  step(0.6, left);
  step(0.01, above, "skill2");
  expect(c.state).toBe("idle");
  expect(c.facing).toEqual(right);
});

it("技能后摇接左键重新瞄准，闪避仍由移动决定", () => {
  const { c, step } = setup();
  c.run.slots[0] = { id: "wave", level: 1, remaining: 0, total: 0 };
  step(0, left, "skill1");
  step(0.17, above, "attack");
  expect(c.facing).toEqual({ x: 0, y: -1 });
  step(0.28, below, "dodge");
  expect(c.dodgeDirection).toEqual(right);
});

it("360 个方向的普攻和月牙不吸附八向，判定中心沿点击射线", () => {
  for (let i = 0; i < 360; i++) {
    const rad = i * Math.PI / 180;
    const pointer = { x: origin.x + Math.cos(rad) * 220, y: origin.y + Math.sin(rad) * 220 };
    const { c, step } = setup();
    step(0, pointer, "attack");
    expect(c.facing.x).toBeCloseTo(Math.cos(rad), 10);
    expect(c.facing.y).toBeCloseTo(Math.sin(rad), 10);
    step(0.6, above);
    c.run.slots[0] = { id: "wave", level: 1, remaining: 0, total: 0 };
    step(0, pointer, "skill1");
    step(0.11, below);
    step(0.12, above);
    const b = c.skills.bolts[0];
    expect(b.position.x).toBeCloseTo(origin.x + Math.cos(rad) * b.distance, 9);
    expect(b.position.y).toBeCloseTo(origin.y + Math.sin(rad) * b.distance, 9);
  }
});

it.each(["dash", "spin", "boost"] as const)("%s 起手保留 3:1 瞄准分量", id => {
  const { c, step } = setup();
  c.run.slots[0] = { id, level: 1, remaining: 0, total: 0 };
  step(0, { x: 700, y: 330 }, "skill1");
  step(0.08, above);
  expect(c.skills.lastAim.x).toBeCloseTo(3 / Math.sqrt(10));
  expect(c.skills.lastAim.y).toBeCloseTo(1 / Math.sqrt(10));
  if (id === "dash") {
    const v = c.skills.movement!.velocity!;
    expect(v.x / v.y).toBeCloseTo(3);
  }
});

it("偏离人物帧 18° 的突刺只命中精确瞄准线上的目标", () => {
  const c = new CombatController();
  const b = new ActionButtons();
  const hit: string[] = [];
  const targets = [{ x: 120, y: 40 }, { x: 120, y: 0 }].map(({ x, y }, index) => ({
    id: String(index), position: { x: origin.x + x, y: origin.y + y },
    health: { current: 100, max: 100 },
    takeDamage: () => {
      hit.push(String(index));
      return { applied: 10, health: { current: 90, max: 100 }, defeated: false };
    },
  }));
  b.set("attack", true);
  for (const dt of [0, 0.13, 0.03]) {
    c.update(dt, { aim: right, move: right, buttons: b.sample(), pointerWorld: targets[0].position }, origin, targets);
  }
  expect(frameDirection(c.facing)).toBe(0);
  expect(hit).toEqual(["0"]);
});
