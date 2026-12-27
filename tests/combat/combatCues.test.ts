import { expect, it } from "vitest";
import { CombatController } from "../../src/combat/CombatController";
import { CombatCues, type CombatCue } from "../../src/combat/CombatCues";
import type { Hit } from "../../src/combat/DamageResolver";
import { ActionButtons } from "../../src/core/inputState";
import type { Skill } from "../../src/config/build";

function setup(skill: Skill = "dash") {
  const combat = new CombatController();
  const played: CombatCue[] = [];
  const cues = new CombatCues(cue => played.push(cue));
  const keys = new ActionButtons();
  const aim = { x: 1, y: 0 };
  const origin = { x: 0, y: 0 };
  combat.run.choices = [skill];
  combat.run.choose(combat.run.offerId, { id: skill });
  const step = (dt: number, button?: "attack" | "skill1" | "dodge") => {
    if (button) keys.set(button, true);
    combat.update(dt, { aim, move: origin, buttons: keys.sample(), pointerWorld: null }, origin, []);
    cues.update(combat, dt);
    if (button) keys.set(button, false);
  };
  return { combat, cues, played, step };
}

const hit: Hit = {
  kind: "normal", sourceId: "thrust_1", targetId: "enemy", instance: 1, segment: 1,
  critical: false, applied: 24, absorbed: 0, defeated: false, health: { current: 6, max: 30 },
};

it("三连挥空各响一次，缓存输入不提前播放，闪避取消只响一次", () => {
  const { played, step } = setup();
  step(0, "attack");
  step(0.12);
  step(0.08, "attack");
  expect(played).toEqual(["thrust"]);
  step(0.08);
  step(0.2, "attack");
  step(0.19);
  step(0.3);
  step(0.26, "dodge");
  step(0.1);
  expect(played).toEqual(["thrust", "rise", "slam", "dodge"]);
});

it.each(["dash", "spin", "wave"] as const)("%s 生效时播放，冷却期间不重播", skill => {
  const { played, step } = setup(skill);
  step(0, "skill1");
  expect(played).toEqual([]);
  for (let i = 0; i < 65; i++) step(0.01);
  step(0.01, "skill1");
  step(0.2);
  expect(played).toEqual([skill]);
});

it("技能前摇被打断后无残留音效", () => {
  const { combat, played, step } = setup("wave");
  step(0, "skill1");
  combat.stagger({ x: 1, y: 0 });
  step(0.2);
  expect(played).toEqual([]);
});

it("超载仅自然结束时播放收束声", () => {
  for (const cleared of [true, false]) {
    const { combat, played, step } = setup("boost");
    step(0, "skill1");
    step(1);
    if (cleared) combat.run.resetEncounter();
    step(0.1);
    step(4);
    expect(played).toEqual(cleared ? ["boost"] : ["boost", "boost-end"]);
  }
});

it("群攻共用接触声，暴击提示独立，木桩不叠加敌人受击声", () => {
  const { cues, played, step } = setup();
  cues.contact({ ...hit, applied: 0 }, false);
  cues.contact(hit, false);
  for (let i = 0; i < 5; i++) cues.contact({ ...hit, critical: true }, false);
  step(0.2);
  cues.contact({ ...hit, segment: 3 }, false);
  step(0.2);
  cues.contact({ ...hit, guarded: true }, false);
  step(0.2);
  cues.contact(hit, true);
  expect(played).toEqual(["impact", "critical", "crush", "guard", "woodHit"]);
});

it("护盾全吸收不触发扣血声，破盾时两类声音可同时播放", () => {
  const { cues, played } = setup();
  cues.received({ ...hit, kind: "enemy", absorbed: 24, applied: 0 });
  expect(played).toEqual(["guard"]);
  cues.received({ ...hit, kind: "enemy", absorbed: 4 });
  expect(played).toEqual(["guard", "guard", "hurt"]);
});
