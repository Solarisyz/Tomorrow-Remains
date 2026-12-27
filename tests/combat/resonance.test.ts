import { expect, it } from "vitest";
import { CombatController } from "../../src/combat/CombatController";
import { DamageResolver, type Hit } from "../../src/combat/DamageResolver";
import { affinity, linked, paths, type Path } from "../../src/config/resonance";
import { ActionButtons } from "../../src/core/inputState";
import type { GameplayAction } from "../../src/core/contracts";
import { Health } from "../../src/core/Health";
import { ExpeditionRun } from "../../src/upgrades/ExpeditionRun";
import { RunState } from "../../src/upgrades/RunState";

function build(...picks: Path[]) {
  const run = new RunState(() => 0);
  run.choose(run.offerId, { id: "dash" });
  for (const pick of picks) {
    run.clear(run.stage);
    run.rewards = [pick];
    expect(run.choose(run.offerId,pick)).toBe(true);
  }
  run.slots[0] = { id: "shield", level: 1, remaining: 0, total: 0 };
  run.slots[1] = { id: "dash", level: 3, mutation: "a", remaining: 0, total: 0 };
  const hits: Hit[] = [];
  const c = new CombatController(undefined,run,new DamageResolver(() => 0.99, h => hits.push(h)));
  const origin = { x: 0, y: 0 }, aim = { x: 1, y: 0 };
  const make = (x: number) => {
    const hp = new Health(2000);
    return { id: "enemy-" + x, position: { x, y: 0 }, get health() { return hp.state; },
      takeDamage: hp.takeDamage.bind(hp) };
  };
  const targets = [make(60),make(70)];
  const keys = new ActionButtons();
  function step(dt: number, action?: GameplayAction) {
    if (action) keys.set(action,true);
    c.update(dt,{ aim, move: origin, pointerWorld: null, buttons: keys.sample() },origin,targets);
    if (action) keys.set(action,false);
  }
  function flash() { step(0,"dodge"); step(0.25,"attack"); step(0.1); }
  function combo() {
    step(0,"attack"); step(0.15); step(0.13,"attack");
    step(0.17); step(0.22,"attack"); step(0.29);
  }
  return { c, run, step, targets, hits, flash, combo, origin, effects: c.skills.resonance };
}

it("初始技能三条路线各一，正式奖励一次两阶，交换、刷新和旧报价不重复授予", () => {
  for (const random of [0,0.42,0.99]) {
    const r = new ExpeditionRun("garden",() => random);
    expect(r.choices.map(id => affinity[id])).toEqual(paths);
    r.choose(r.offerId,{ id:r.choices[0] });
    expect(r.ranks).toEqual({ blade:1,star:0,shade:0 });
    r.clear(1);
    const old = r.offerId;
    r.rewards = ["blade", "star", "gold"];
    expect(r.choose(old,"blade")).toBe(true);
    expect(r.choose(old,"star")).toBe(false);
    expect(r.choose(old,"gold")).toBe(false);
    r.openRestShop();
    r.gold = 100;
    expect(r.stats.value.haste).toBeCloseTo(1.18);
    r.refresh(r.offerId); r.swap();
    expect(r.choose(r.offerId,"shade")).toBe(false);
    r.closeShop(r.offerId);
    r.resetEncounter();
    expect(r.ranks).toEqual({ blade:3,star:0,shade:0 });
    expect(new ExpeditionRun().ranks.blade).toBe(0);
  }
});

it("锋鸣满阶下劈必暴，群体命中只产生两次震波，单击不递归", () => {
  const { c, combo, hits, step } = build("blade","blade","blade","blade");
  combo();
  expect(c.skills.zones.pending).toHaveLength(2);
  step(1);
  expect(hits.filter(h => h.segment === 3).map(h => h.applied)).toEqual([65,65]);
  expect(hits.filter(h => h.sourceId === "quake").map(h => h.applied)).toEqual([23,23,23,23]);
  expect(c.skills.zones.pending).toHaveLength(0);
});

it("震波不穿墙，不因打碎障碍产生，带伤害的技能不递归引发震波", () => {
  const a = build("blade");
  a.c.isEnemy = () => false;
  a.combo(); a.step(1);
  expect(a.hits.every(h => h.kind === "normal")).toBe(true);
  const b = build("blade");
  b.c.skills.blocked = p => p.x >= 64 && p.x < 68;
  b.combo(); b.step(0.2);
  expect(b.hits.filter(h => h.sourceId === "quake").map(h => h.targetId)).toEqual(["enemy-60"]);
});

it("引星双段加伤和飞星，群体命中每段只折返一次冷却，双闪跨层回充", () => {
  const { run, effects, hits, step } = build("star","star","star","star");
  Object.assign(run.slots[1]!,{ remaining: 1, total: 3.5, charges: 0 });
  step(0,"skill1"); step(0.23,"attack"); step(0.12); step(0.16,"attack"); step(0.18); step(0.1);
  expect(hits.filter(h => h.kind === "normal").map(h => h.applied)).toEqual([40,40,50,50]);
  expect(hits.filter(h => h.sourceId === "starlight")).toHaveLength(4);
  expect(effects.charges).toBe(0);
  expect(run.slots[0]?.remaining).toBeCloseTo(12 - 0.79 - 2.4);
  expect(run.slots[1]?.charges).toBe(1);
  expect(run.slots[1]?.remaining).toBeCloseTo(4.5 - 0.79 - 2.4);
});

it("引星到期、空挥、冷却拒绝和训练重置都不留下额外触发", () => {
  const { c, effects, step, targets, run } = build("star","star");
  step(0,"skill1"); step(4);
  expect(effects.charges).toBe(0);
  step(0,"skill1");
  expect(effects.charges).toBe(0);
  targets.length = 0;
  step(0,"skill2"); step(0.3,"attack"); step(0.2);
  expect(effects.charges).toBe(0);
  expect(run.slots[0]?.remaining).toBeCloseTo(7.5);
  step(0.3); step(0,"skill2");
  c.skills.resetTraining();
  expect(effects.remaining).toBe(0);
});

it("掠影完美闪避和闪袭两个触发点分别回斩，回生只治疗一次", () => {
  const { c, run, effects, step, origin, hits } = build("shade","shade","shade","shade");
  run.hp.takeDamage({ amount: 15 });
  step(0,"dodge");
  expect(c.evadeContact(origin)).toBe("perfect");
  expect(c.evadeContact(origin)).toBe("immune");
  step(0.25,"attack"); step(0.07); step(0.5);
  expect(run.hp.state.current).toBe(89);
  expect(effects.healCooldown).toBeCloseTo(3.18);
  expect(hits.filter(h => h.sourceId === "aftercut").map(h => h.applied)).toEqual(Array(8).fill(30));
});

it("联动只在两条路线合计达到三阶时生效，破阵改接下劈且流刃补充引星", () => {
  expect(linked({ blade:1,star:1,shade:1 },"rush")).toBe(false);
  const { c, flash, step, effects } = build("blade","blade","shade","star");
  flash();
  step(0.12,"attack");
  expect(c.comboIndex).toBe(3);
  step(0.26);
  expect(effects.charges).toBe(1);
  expect(effects.notice).not.toContain("流刃");
});

it("回闪只回充冷却最短技能的一次，不重复补满双闪", () => {
  const { c, run, origin, step } = build("shade","star","star");
  Object.assign(run.slots[0]!,{ remaining: 2, total:12 });
  Object.assign(run.slots[1]!,{ remaining: 1, total:3.5, charges:0 });
  step(0,"dodge"); c.evadeContact(origin); c.evadeContact(origin);
  expect(run.slots[0]?.remaining).toBe(2);
  expect(run.slots[1]).toMatchObject({ remaining:3.5,charges:1 });
  expect(c.skills.resonance.notice).not.toContain("回闪");
});

it("五次正式奖励预览与实扣阶数一致，满阶退池，重试保留联动", () => {
  const run = new ExpeditionRun("garden", () => 0.99);
  run.choose(run.offerId,{ id:run.choices[0] });
  for (const [stage,path,current,target] of [[1,"blade",1,3],[2,"blade",3,4],[3,"star",0,2],[4,"star",2,4],[5,"shade",0,2]] as const) {
    expect(run.clear(stage)).toBe(true);
    if (stage >= 3) expect(run.rewards).not.toContain("blade");
    if (stage === 5) expect(run.rewards).not.toContain("star");
    expect(run.previewResonance(path)).toEqual({current,target});
    expect(run.choose(run.offerId,path)).toBe(true);
    expect(run.ranks[path]).toBe(target);
  }
  expect(run.phase).toBe("boss");
  expect(linked(run.startBossAttempt().ranks,"cycle")).toBe(true);
});
