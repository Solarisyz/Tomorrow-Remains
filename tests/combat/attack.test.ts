import { expect, it } from "vitest";
import { inAttack } from "../../src/combat/AttackResolver";
import { longswordAttacks, validateAttacks } from "../../src/weapons/longswordAttacks";
import { DamageResolver } from "../../src/combat/DamageResolver";
import { CombatController } from "../../src/combat/CombatController";
import { ActionButtons } from "../../src/core/inputState";
import { Health } from "../../src/core/Health";

const origin = { x: 0, y: 0 };
const right = { x: 1, y: 0 };
const first = longswordAttacks[0];

it.each([
  { attack: first, far: 150, halfWidth: 25 },
  { attack: longswordAttacks[1], far: 110, halfWidth: 30 },
  { attack: longswordAttacks[2], far: 110, halfWidth: 30 },
])("$attack.id 八向矩形从前方 30 延伸至 $far，包含四角并排除边界外的点", ({ attack, far, halfWidth }) => {
  for (let i = 0; i < 8; i++) {
    const aim = { x: Math.cos(i * Math.PI / 4), y: Math.sin(i * Math.PI / 4) };
    const hit = (d: number, side: number) => inAttack(origin, aim, {
      x: d * aim.x - side * aim.y, y: d * aim.y + side * aim.x,
    }, attack);
    expect(hit(29.99, 0)).toBe(false);
    expect(hit(far + 0.01, 0)).toBe(false);
    for (const sign of [-1, 1]) {
      expect(hit(30, sign * halfWidth)).toBe(true);
      expect(hit(far, sign * halfWidth)).toBe(true);
      expect(hit(60, sign * (halfWidth + 0.01))).toBe(false);
    }
  }
});

it("拒绝无效动作数据", () => {
  for (const box of [{ width: 0 }, { length: NaN }, { centerOffset: Infinity }]) {
    const hitbox = { ...first.hitbox, ...box };
    expect(() => validateAttacks([{ ...first, hitbox }, ...longswordAttacks.slice(1)])).toThrow(first.id);
  }
  for (const patch of [{ activeEnd: 0 },
    { totalDuration: Infinity }, { damageMultiplier: -1 }, { cancel: [0.3, 0.2] as const }]) {
    expect(() => validateAttacks([{ ...first, ...patch }, ...longswordAttacks.slice(1)])).toThrow(first.id);
  }
});

function setup() {
  const combat = new CombatController(undefined, undefined, new DamageResolver(() => .99));
  const buttons = new ActionButtons();
  const pool = new Health(1000);
  const target = { id: "dummy", position: { x: 100, y: 0 },
    get health() { return pool.state; }, takeDamage: pool.takeDamage.bind(pool) };
  function step(dt: number, attack = false, dodge = false, aim = right, move = origin) {
    buttons.set("attack", attack);
    buttons.set("dodge", dodge);
    combat.update(dt, { move, aim, pointerWorld: null, buttons: buttons.sample() }, origin, [target]);
  }
  step(0, true);
  return { combat, step, target };
}

it("T03/04/10/19 突刺锁向，长按只命中一次，收招回到待机", () => {
  const { combat, step, target } = setup();
  expect(combat.attack).toBe(first);
  step(0.119, true);
  expect(target.health.current).toBe(1000);
  step(0.001, true, false, { x: -1, y: 0 });
  expect(target.health.current).toBe(976);
  for (let i = 0; i < 80; i++) step(0.01, true);
  expect(target.health.current).toBe(976);
  expect(combat.state).toBe("idle");
});

it("T20 生效窗口结束后进入范围不命中", () => {
  const { step, target } = setup();
  target.position.x = 151;
  step(0.2);
  target.position.x = 100;
  step(0.05);
  expect(target.health.current).toBe(1000);
});

it.each([[110, 903], [111, 976]])("T05/08/09 目标在前方 %i 时按各段范围结算，无第四段", (distance, remaining) => {
  const { combat, step, target } = setup();
  target.position.x = distance;
  step(0.12);
  step(0.08, true);
  expect(combat.bufferRemaining).toBeCloseTo(0.25);
  step(0.08);
  expect(combat.comboIndex).toBe(2);
  expect(combat.elapsed).toBe(0);
  step(0.2, true);
  step(0.19);
  expect(combat.comboIndex).toBe(3);
  step(0.3, true);
  step(0.52);
  expect(combat.state).toBe("idle");
  expect(target.health.current).toBe(remaining);
});

it("T06 重复输入不续期，过期缓存不触发", () => {
  const { combat, step } = setup();
  step(0.01);
  step(0.01, true);
  step(0.1);
  step(0.08, true);
  step(0.08);
  expect(combat.comboIndex).toBe(1);
  expect(combat.bufferRemaining).toBe(0);
});

it("T07 窗口内直接接段，大步进不跳段", () => {
  const { combat, step } = setup();
  step(0.29);
  step(0.01, true);
  expect(combat.comboIndex).toBe(2);
  step(0.2);
  step(0.01, true);
  step(1);
  expect(combat.comboIndex).toBe(3);
  expect(combat.elapsed).toBe(0);
});

it("T11/12/15/16/17/18 取消优先，闪避期间忽略攻击和再次闪避", () => {
  const { combat, step } = setup();
  step(0.1, false, true);
  expect(combat.state).toBe("attacking");
  step(0.1, true);
  step(0.05);
  expect(combat.canCancel).toBe(true);
  step(0.03, true, true);
  expect(combat.comboIndex).toBe(0);
  expect(combat.bufferRemaining).toBe(0);
  expect(combat.dodgeDirection?.x).toBe(-1);
  expect(combat.isInvulnerable).toBe(true);
  step(0.1);
  step(0.15, true, true);
  expect(combat.isInvulnerable).toBe(false);
  expect(combat.state).toBe("dodging");
  step(0.2);
  expect(combat.state).toBe("idle");
  step(0.02, true);
  expect(combat.comboIndex).toBe(1);
});

it.each([2, 3])("T13/14 第 %i 段独立取消窗口与移动方向", index => {
  const { combat, step } = setup();
  step(0.2);
  step(0.08, true);
  if (index === 3) {
    step(0.2);
    step(0.19, true);
  }
  step(index === 2 ? 0.349 : 0.549);
  expect(combat.canCancel).toBe(false);
  step(0.001, false, true, right, { x: 0, y: 1 });
  expect(combat.state).toBe("dodging");
  expect(combat.dodgeDirection).toEqual({ x: 0, y: 1 });
});

it("T24 连续取消 100 轮不保留攻击请求", () => {
  const { combat, step } = setup();
  for (let i = 0; i < 100; i++) {
    step(0.18);
    step(0.07, true, true);
    expect(combat.state).toBe("dodging");
    step(0.45);
    expect(combat.bufferRemaining).toBe(0);
    step(0.01, true);
    expect(combat.comboIndex).toBe(1);
  }
});

it("调试范围与生效区间同步，闪避清空范围，结束恢复首段预览", () => {
  const { combat, step, target } = setup();
  expect(combat.attackPhase).toBe("startup");
  step(first.activeStart);
  expect(combat.attackPhase).toBe("active");
  expect(target.health.current).toBe(976);
  step(first.activeEnd - first.activeStart);
  expect(combat.attackPhase).toBe("recovery");
  step(0.01, false, true);
  expect(combat.rangeAttack).toBeUndefined();
  step(0.45);
  expect(combat.attackPhase).toBe("preview");
  expect(combat.rangeAttack).toBe(first);
});

it("贴身判定接受近端相交的躯体，远端、侧面和背后不扩张", () => {
  for (const attack of longswordAttacks) {
    const hit = (x: number, y = 0) => inAttack(origin, right, { x, y }, attack, 15);
    expect(hit(27)).toBe(true);
    expect(hit(14)).toBe(false);
    expect(hit(-1)).toBe(false);
    expect(hit(27, attack.hitbox.width / 2 + 0.1)).toBe(false);
    expect(hit(attack.hitbox.centerOffset + attack.hitbox.length / 2 + 0.01)).toBe(false);
  }
});
