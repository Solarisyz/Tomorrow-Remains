import { expect, it } from "vitest";
import { CombatController } from "../../src/combat/CombatController";
import { HitStop } from "../../src/combat/HitStop";
import { combatConfig } from "../../src/config/combat";
import { ActionButtons } from "../../src/core/inputState";
import { dodgeFrame } from "../../src/player/DodgePose";

const origin = { x: 0, y: 0 };
const aim = { x: 1, y: 0 };

function setup() {
  const combat = new CombatController();
  const keys = new ActionButtons();
  function step(dt: number, button?: "dodge" | "attack" | "skill1") {
    if (button) keys.set(button, true);
    combat.update(dt, { aim, move: origin, pointerWorld: null, buttons: keys.sample() }, origin, []);
    if (button) keys.set(button, false);
  }
  return { combat, step };
}

it.each([
  [0, "perfect"], [0.119, "perfect"], [0.12, "immune"], [0.249, "immune"], [0.25, "exposed"],
] as const)("闪避后 %s 秒实际接触时判定为 %s", (time, outcome) => {
  const { combat, step } = setup();
  step(0, "dodge");
  step(time);
  expect(combat.perfectProgress).toBeUndefined();
  expect(combat.evadeContact()).toBe(outcome);
});

it("多次接触只确认一次，成功后免伤至收势结束，下一次闪避可独立判定", () => {
  const { combat, step } = setup();
  step(0, "dodge");
  step(0.1);
  expect(combat.evadeContact()).toBe("perfect");
  expect(combat.evadeContact()).toBe("immune");
  step(0.175);
  expect(combat.perfectProgress).toBeCloseTo(0.5);
  expect(combat.evadeContact()).toBe("immune");
  expect(combat.stagger(aim)).toBe(false);
  step(0.175);
  expect(combat.state).toBe("idle");
  expect(combat.perfectProgress).toBeUndefined();
  expect(combat.evadeContact()).toBe("exposed");
  step(0, "dodge");
  expect(combat.evadeContact()).toBe("perfect");
});

it("空闪不延长免伤，瞬影突进也不能免伤或触发完美闪避", () => {
  const { combat, step } = setup();
  combat.run.choices = ["dash"];
  combat.run.choose(combat.run.offerId, { id: "dash" });
  step(0, "dodge");
  step(0.3);
  expect(combat.evadeContact()).toBe("exposed");
  step(0.15);
  step(0, "skill1");
  step(0.05);
  expect(combat.evadeContact()).toBe("exposed");
  expect(combat.perfectProgress).toBeUndefined();
});

it("普攻后摇允许闪避取消，起手当帧可触发完美闪避", () => {
  const { combat, step } = setup();
  step(0, "attack");
  step(combat.attack!.cancel![0], "dodge");
  expect(combat.comboIndex).toBe(0);
  expect(combat.evadeContact()).toBe("perfect");
});

it("八向压身、腾起和落地共用原始脚底锚点，收势回到普通闪避末帧", () => {
  for (let direction = 0; direction < 8; direction++) {
    const start = dodgeFrame(direction, 0.1, 0);
    const air = dodgeFrame(direction, 0.55, 0.5);
    const end = dodgeFrame(direction, 1, 1);
    expect(start.heightOffset).toBeLessThan(0);
    expect(air.heightOffset).toBeGreaterThan(dodgeFrame(direction, 0.55).heightOffset);
    expect(new Set([start.key, air.key, end.key]).size).toBe(3);
    expect(end.key).toEqual(dodgeFrame(direction, 1).key);
    expect(end.heightOffset).toBeCloseTo(0);
    expect(end.lean).toBeCloseTo(0);
    expect(start.flip).toBe(direction >= 3 && direction <= 5);
  }
});

it.each([30, 60, 144])("%i Hz 下的完美闪避与同时命中的剑气只取最长顿帧", fps => {
  const stop = new HitStop();
  stop.perfectDodge();
  stop.request({ kind: "skill", applied: 5, segment: 0 });
  const frames = Math.round(combatConfig.perfectDodge.hitStop * fps);
  for (let i = 0; i <= frames; i++) {
    stop.advance(1 / fps);
    expect(stop.frozen).toBe(i < frames);
  }
});
