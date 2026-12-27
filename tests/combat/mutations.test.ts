import { expect, it, vi } from "vitest";
import { CombatController } from "../../src/combat/CombatController";
import { DamageResolver, type Hit } from "../../src/combat/DamageResolver";
import { Health } from "../../src/core/Health";
import { ActionButtons } from "../../src/core/inputState";
import { coins, goods, mutationChance, skillIds, skills, type Skill, type Level, type Mutation } from "../../src/config/build";
import { RunState } from "../../src/upgrades/RunState";
import { ExpeditionRun } from "../../src/upgrades/ExpeditionRun";

function setup(id: Skill, mutation?: Mutation, x = 100, level: Level = 3) {
  const run = new RunState(() => 0);
  run.choices = [id];
  run.choose(run.offerId, { id });
  const slot = run.slots[0]!;
  Object.assign(slot, { level, mutation });
  const hits: Hit[] = [];
  const c = new CombatController(undefined, run, new DamageResolver(() => 0.99, h => hits.push(h)));
  const keys = new ActionButtons();
  const hp = new Health(5000);
  const target = {
    id: "enemy", position: { x, y: 0 }, get health() { return hp.state; },
    takeDamage: hp.takeDamage.bind(hp), knockback: vi.fn(), pull: vi.fn(),
  };
  const aim = { x: 1, y: 0 };
  const origin = { x: 0, y: 0 };
  function step(dt: number, action?: "skill1" | "skill2" | "attack") {
    if (action) keys.set(action, true);
    c.update(dt, { aim, move: { x: 0, y: 0 }, pointerWorld: null, buttons: keys.sample() }, origin, [target]);
    if (action) keys.set(action, false);
  }
  const cast = () => step(0, "skill1");
  return { c, slot, run, step, cast, origin, target, hits, s: c.skills };
}

it.each(skillIds)("%s 抽卡逐级升满，未选分支不消耗报价，换栏保留突变且不再重复抽到", id => {
  const rolls: number[] = [];
  const r = new RunState(() => rolls.shift() ?? 0);
  const rollSkill = () => {
    rolls.push(0.8, (skillIds.indexOf(id) + 0.5) / skillIds.length);
    r.clear(r.stage);
  };
  r.choices = [id];
  r.choose(r.offerId, { id });
  for (const level of [2, 3]) {
    rollSkill();
    expect(r.choose(r.offerId, { id, mutation: "a" })).toBe(false);
    expect(r.choose(r.offerId, { id })).toBe(true);
    expect(r.slots[0]).toMatchObject({ id, level });
    expect(r.slots[0]?.mutation).toBeUndefined();
  }
  rollSkill();
  const offer = r.offerId;
  expect(r.rewards).toContain(id);
  expect(r.choose(offer, { id })).toBe(false);
  expect(r.choose(offer, { id, mutation: "a" })).toBe(true);
  expect(r.choose(offer, { id, mutation: "b" })).toBe(false);
  r.openRestShop();
  r.swap();
  r.closeShop(r.offerId);
  expect(r.slots[1]).toMatchObject({ id, level: 3, mutation: "a" });
  rollSkill();
  expect(r.rewards).not.toContain(id);
});

it("满级卡按概率独立抽取，芯片不能突变，抽取券确认一次扣款，满级替换为二级", () => {
  let roll = mutationChance;
  const r = new RunState(() => roll);
  r.choices = ["wave"];
  r.choose(r.offerId, { id: "wave" });
  r.slots[0]!.level = 3;
  r.slots[1] = { id: "dash", level: 2, total: 0, remaining: 0 };
  r.openRestShop();
  expect(r.choices).not.toContain("wave");
  r.closeShop(r.offerId);
  roll = 0;
  r.clear(1);
  expect(r.rewards).not.toContain("wave");
  expect(r.choose(r.offerId, { id: "wave", mutation: "a" })).toBe(false);
  roll = mutationChance - 0.001;
  r.choose(r.offerId, "gold");
  r.openRestShop();
  r.stock = ["chip", "ticket"];
  const old = r.offerId;
  expect(r.buy(old, "chip", { id: "wave", mutation: "b" })).toBe(false);
  expect(r.buy(old, "ticket", { id: "wave" })).toBe(false);
  expect(r.gold).toBe(coins.clear + coins.reward);
  expect(r.buy(old, "ticket", { id: "wave", mutation: "b" })).toBe(true);
  expect(r.buy(old, "ticket", { id: "wave", mutation: "a" })).toBe(false);
  expect(r.gold).toBe(coins.clear + coins.reward - goods.ticket[1]);
  r.closeShop(r.offerId);
  r.clear(2);
  const id = "spin";
  r.rewards = [id];
  expect(r.choose(r.offerId, { id, slot: 0 })).toBe(true);
  expect(r.slots[0]).toEqual({ id, level: 2, total: 0, remaining: 0 });
});

for (const level of [1, 2, 3] as const) {
  it.each(["dash", "spin", "wave", "gravity", "thunder"] as const)("%s Lv." + level + " 只伤害一次，不能击退、硬直或提供无敌", id => {
    const { cast, step, target, origin, c, hits } = setup(id, undefined, 100, level);
    cast();
    step(0.05);
    expect(c.isInvulnerable).toBe(false);
    if (id === "dash") origin.x = 110;
    for (let i = 0; i < 50; i++) step(0.03);
    expect(hits.map(h => h.applied)).toEqual([Math.round(24 * skills[id].power[level - 1])]);
    expect(target.knockback).not.toHaveBeenCalled();
  });
  it("护盾、格挡与超载 Lv." + level + " 保留辅助效果", () => {
    const shield = setup("shield", undefined, 100, level);
    shield.cast();
    shield.step(0.1);
    expect(shield.run.shield).toBe(Math.round(skills.shield.fraction[level - 1] * 100));
    const boost = setup("boost", undefined, 100, level);
    boost.cast();
    expect(boost.run.stats.remaining("boost")).toBe(skills.boost.seconds[level - 1]);
    const counter = setup("counter", undefined, 100, level);
    counter.cast();
    counter.step(0.34);
    expect(counter.hits).toHaveLength(0);
    expect(counter.c.evadeContact()).toBe("counter");
    expect(counter.c.evadeContact()).toBe("exposed");
    counter.step(0.02);
    expect(counter.hits.map(h => h.applied)).toEqual([Math.round(24 * skills.counter.power[level - 1])]);
  });
}

it("双闪按顺序充能，残影斩沿真实路径每目标只追加一次", () => {
  const d = setup("dash", "a");
  d.cast(); d.step(0.3); d.cast();
  expect(d.slot.charges).toBe(0);
  d.step(0.3); d.cast();
  expect(d.s.cast).toBeUndefined();
  d.step(2.9);
  expect(d.slot.charges).toBe(1);
  d.step(3.5);
  expect(d.slot.charges).toBe(2);
  const e = setup("dash", "b", 15);
  e.cast(); e.step(0.04);
  e.origin.x = 35; e.step(0.05); e.step(0.2); e.step(0.25);
  expect(e.hits.map(h => h.applied)).toEqual([60, 36]);
});

it("回旋斩双圈独立去重，扩大分支只命中一次", () => {
  const a = setup("spin", "a");
  a.cast(); a.step(0.4); a.step(0.2);
  expect(a.hits.map(h => h.applied)).toEqual([77, 48]);
  const b = setup("spin", "b", 215);
  b.cast(); b.step(0.12); b.step(0.2);
  expect(b.hits).toHaveLength(1);
  expect(b.target.knockback.mock.calls).toEqual([[b.origin, 45, 0.2]]);
});

it("三向剑气独立出刃，爆炸分支不会递归触发", () => {
  const a = setup("wave", "a");
  a.cast(); a.step(0.1);
  expect(a.s.bolts.map(b => Math.round(b.cast.aim.y * 2))).toEqual([0, -1, 1]);
  const b = setup("wave", "b");
  b.cast(); b.step(0.1); b.step(0.05); b.step(1);
  expect(b.hits.map(h => h.applied)).toEqual([58, 24]);
});

it("超载可延时，附加剑气按普攻段触发一次且不触发月爆", () => {
  const a = setup("boost", "a");
  a.cast();
  expect(a.run.stats.remaining("boost")).toBe(13);
  const b = setup("boost", "b");
  b.cast(); b.step(0, "attack");
  for (let i = 0; i < 20; i++) b.step(0.03);
  expect(b.hits.filter(h => h.kind === "skill").map(h => h.applied)).toEqual([19]);
});

it("碎晶引爆和持盾回血互斥，破盾后停止恢复", () => {
  const a = setup("shield", "a");
  a.cast(); a.step(0.1);
  a.c.receiveDamage(25, "enemy", a.origin);
  expect(a.run.shield).toBe(15);
  expect(a.s.zones.pending).toHaveLength(0);
  a.c.receiveDamage(15, "enemy", a.origin);
  expect(a.run.shield).toBe(0);
  a.step(0.01);
  expect(a.hits.filter(h => h.kind === "skill").map(h => h.applied)).toEqual([60]);
  const b = setup("shield", "b");
  b.run.hp.takeDamage({ amount: 15 });
  b.cast(); b.step(0.1); b.step(2);
  expect(b.run.hp.state.current).toBe(89);
  b.run.shield = 0; b.s.shieldBroken(b.origin); b.step(2);
  expect(b.run.hp.state.current).toBe(89);
  expect(b.hits).toHaveLength(0);
});

it("反击过期无效，成功触发刷新或回血", () => {
  for (const branch of ["a", "b"] as const) {
    const r = setup("counter", branch);
    r.run.hp.takeDamage({ amount: 30 });
    r.cast();
    expect(r.c.evadeContact()).toBe("counter");
    expect(r.slot.remaining).toBe(branch === "a" ? 0 : 5);
    expect(r.run.hp.state.current).toBe(branch === "a" ? 70 : 80);
  }
  const late = setup("counter", "a");
  late.cast(); late.step(0.35);
  expect(late.c.evadeContact()).toBe("exposed");
  late.step(0.3);
  expect(late.hits).toHaveLength(0);
});

it("领域按时脉冲，易伤按位置和剑术标签计算，退出后不保留", () => {
  const a = setup("gravity", "a");
  a.cast(); a.step(0.2); a.step(1.5);
  expect(a.hits.map(h => h.applied)).toEqual([36, 12, 12, 12]);
  expect(a.target.pull.mock.calls).toEqual([[{ x: 155, y: 0 }]]);
  const b = setup("gravity", "b");
  b.cast(); b.step(0.16);
  expect(b.s.zones.bonus(b.target.position)).toBe(1.35);
  expect(b.s.zones.bonus(b.target.position, "spin")).toBe(1.5);
  expect(b.s.zones.bonus({ x: 400, y: 0 })).toBe(1);
  b.step(0.5);
  expect(b.s.needsTargets).toBe(true);
  expect(b.target.pull).toHaveBeenCalledTimes(2);
  b.target.position.x = 500;
  b.step(0.1);
  expect(b.target.pull).toHaveBeenCalledTimes(2);
  b.target.position.x = 100;
  b.step(0.1);
  expect(b.target.pull).toHaveBeenCalledTimes(3);
  expect(b.hits).toHaveLength(1);
  b.step(4);
  expect(b.s.zones.bonus(b.target.position)).toBe(1);
});

it("雷霆落刃延迟攻击在收招后继续，天罚仅中心增伤，重置清除待结算效果", () => {
  const a = setup("thunder", "a");
  a.cast(); a.step(0.3); a.step(0.31);
  expect(a.s.needsTargets).toBe(true);
  a.step(0.2);
  expect(a.hits.map(h => h.applied)).toEqual([120, 38, 38]);
  expect(a.target.knockback.mock.calls).toEqual([[{ x: 185, y: 0 }, 0, 1]]);
  a.step(1);
  expect(a.s.zones.paralyzed.size).toBe(0);
  const miss = setup("thunder", "a");
  miss.cast(); miss.step(0.3);
  miss.target.position.x = 500; miss.step(0.22);
  miss.target.position.x = 100; miss.step(0.22);
  expect(miss.hits).toHaveLength(2);
  expect(miss.target.knockback).not.toHaveBeenCalled();
  for (const x of [100, 185]) {
    const b = setup("thunder", "b", x);
    b.cast(); b.step(0.3);
    expect(b.hits[0].applied).toBe(x === 185 ? 216 : 120);
    expect(b.target.knockback).not.toHaveBeenCalled();
  }
  const clean = setup("thunder", "a");
  clean.cast(); clean.step(0.31); clean.s.resetTraining(); clean.step(1);
  expect(clean.hits).toHaveLength(1);
  expect(clean.slot.remaining).toBe(0);
});

it("地形截停前方落点，范围伤害不能穿墙", () => {
  const r = setup("gravity", "a", 135);
  r.s.blocked = p => p.x >= 90 && p.x < 100;
  r.cast(); r.step(0.17); r.step(2);
  expect(r.hits).toHaveLength(0);
});

it.each([1, 2, 3] as const)("护盾等级 %i 持续等级加两秒，未破盾到期不触发碎晶", level => {
  const r = setup("shield", level === 3 ? "a" : undefined, 100, level);
  r.cast(); r.step(0.08);
  r.c.receiveDamage(5, "enemy", r.origin);
  r.step(level + 1.99);
  expect(r.run.shield).toBeGreaterThan(0);
  expect(r.run.shieldRemaining).toBeCloseTo(0.01);
  r.step(0.01); r.step(0.1);
  expect(r.run.shieldRemaining).toBe(0);
  expect(r.run.shield).toBe(0);
  expect(r.hits.filter(h => h.kind === "skill")).toHaveLength(0);
});

it.each(skillIds)("%s 满级未突变按独立概率进券候选，等于阈值不入池", id => {
  for (const [roll, included] of [[mutationChance, false], [mutationChance - 0.001, true]] as const) {
    const rolls: number[] = [];
    const r = new RunState(() => rolls.shift() ?? 0);
    r.choices = [id];
    expect(r.choose(r.offerId, { id })).toBe(true);
    r.slots[0]!.level = 3;
    rolls.push(roll, 0, 0, 0);
    expect(r.openRestShop()).toBe(true);
    expect(r.choices.includes(id)).toBe(included);
    expect(r.choices).toHaveLength(3);
    expect(new Set(r.choices).size).toBe(3);
  }
});

it("双满级技能各自独立入池，已突变不再入池，未掷中时由未装备技能补齐", () => {
  for (const [first, second, a, b] of [
    [0, 0, true, true],
    [0, mutationChance, true, false],
    [mutationChance, 0, false, true],
    [mutationChance, mutationChance, false, false],
  ] as const) {
    const rolls: number[] = [];
    const r = new RunState(() => rolls.shift() ?? 0);
    r.choices = ["wave"];
    r.choose(r.offerId, { id: "wave" });
    r.slots[0]!.level = 3;
    r.slots[1] = { id: "dash", level: 3, total: 0, remaining: 0 };
    rolls.push(first, second, 0, 0, 0);
    r.openRestShop();
    expect(r.choices.includes("wave")).toBe(a);
    expect(r.choices.includes("dash")).toBe(b);
    expect(r.choices).toHaveLength(3);
    expect(new Set(r.choices).size).toBe(3);
  }
  const r = new RunState(() => 0);
  r.choices = ["wave"];
  r.choose(r.offerId, { id: "wave" });
  Object.assign(r.slots[0]!, { level: 3, mutation: "a" });
  r.slots[1] = { id: "dash", level: 3, mutation: "b", total: 0, remaining: 0 };
  r.openRestShop();
  expect(r.choices).not.toContain("wave");
  expect(r.choices).not.toContain("dash");
});

it("芯片升满后买券可突变，取消、换栏、旧报价和关店重进不免费重抽", () => {
  const r = new RunState(() => 0);
  r.choices = ["wave"];
  r.choose(r.offerId, { id: "wave" });
  r.slots[0]!.level = 2;
  r.clear(1);
  r.rewards = ["gold"];
  expect(r.choose(r.offerId, "gold")).toBe(true);
  const saved = coins.clear + coins.reward - goods.chip[1];
  expect(r.gold).toBe(coins.clear + coins.reward);
  expect(r.openRestShop()).toBe(true);
  r.stock = ["small", "chip", "ticket", "attack"];
  expect(r.buy(r.offerId, "chip", { id: "wave" })).toBe(true);
  expect(r.slots[0]).toMatchObject({ id: "wave", level: 3 });
  expect(r.gold).toBe(saved);
  const afterChip = r.offerId;
  const options = [...r.choices];
  expect(options).toContain("wave");
  expect(r.buy(afterChip, "ticket", { id: "wave" })).toBe(false);
  expect(r.buy(afterChip, "ticket", { id: "wave", mutation: "c" as never })).toBe(false);
  expect(r.buy(afterChip, "ticket", { id: "spin", mutation: "a" })).toBe(false);
  expect(r.gold).toBe(saved);
  expect(r.choices).toEqual(options);
  r.swap();
  expect(r.choices).toEqual(options);
  expect(r.buy(afterChip, "ticket", { id: "wave", mutation: "b" })).toBe(false);
  expect(r.closeShop(r.offerId)).toBe(true);
  expect(r.openRestShop()).toBe(true);
  expect(r.choices).toEqual(options);
  expect(r.stock).toEqual(["small", "chip", "ticket", "attack"]);
  expect(r.sold.has("chip")).toBe(true);
  const reopened = r.offerId;
  expect(r.buy(reopened, "ticket", { id: "wave", mutation: "a" })).toBe(true);
  expect(r.slots[1]).toMatchObject({ id: "wave", level: 3, mutation: "a" });
  expect(r.gold).toBe(saved - goods.ticket[1]);
  expect(r.buy(reopened, "ticket", { id: "wave", mutation: "b" })).toBe(false);
  expect(r.gold).toBe(saved - goods.ticket[1]);
});

it("合法突变路径：两次芯片升满后券突变；未投入技能的路径不成型", () => {
  const r = new ExpeditionRun("garden", () => 0);
  r.choices = ["wave"];
  expect(r.choose(r.offerId, { id: "wave" })).toBe(true);
  for (const stage of [1, 2, 3]) {
    expect(r.clear(stage)).toBe(true);
    expect(r.choose(r.offerId, "atk")).toBe(true);
  }
  expect(r.gold).toBe(coins.clear * 3);
  expect(r.openRestShop()).toBe(true);
  expect(r.stock[0]).toBe("small");
  expect(r.stock[1]).toBe("chip");
  expect(r.buy(r.offerId, "chip", { id: "wave" })).toBe(true);
  expect(r.slots[0]).toMatchObject({ id: "wave", level: 2 });
  expect(r.gold).toBe(coins.clear * 3 - goods.chip[1]);
  expect(r.closeShop(r.offerId)).toBe(true);
  expect(r.clear(4)).toBe(true);
  expect(r.choose(r.offerId, "atk")).toBe(true);
  expect(r.clear(5)).toBe(true);
  r.rewards = ["gold"];
  expect(r.choose(r.offerId, "gold")).toBe(true);
  expect(r.gold).toBe(coins.clear * 5 + coins.reward - goods.chip[1]);
  expect(r.openRestShop()).toBe(true);
  r.stock = ["small", "chip", "ticket", "attack"];
  expect(r.buy(r.offerId, "chip", { id: "wave" })).toBe(true);
  expect(r.slots[0]).toMatchObject({ id: "wave", level: 3 });
  expect(r.gold).toBe(coins.clear * 5 + coins.reward - goods.chip[1] * 2);
  expect(r.choices).toContain("wave");
  expect(r.buy(r.offerId, "ticket", { id: "wave" })).toBe(false);
  expect(r.buy(r.offerId, "ticket", { id: "wave", mutation: "b" })).toBe(true);
  expect(r.slots[0]).toMatchObject({ id: "wave", level: 3, mutation: "b" });
  expect(r.closeShop(r.offerId)).toBe(true);
  expect(r.phase).toBe("boss");
  expect(r.gold).toBe(coins.clear * 5 + coins.reward - goods.chip[1] * 2 - goods.ticket[1]);
  expect(r.slots[0]).toMatchObject({ id: "wave", level: 3, mutation: "b" });

  const flat = new ExpeditionRun("garden", () => 0);
  flat.choices = ["wave"];
  expect(flat.choose(flat.offerId, { id: "wave" })).toBe(true);
  for (const stage of [1, 2, 3, 4, 5]) {
    expect(flat.clear(stage)).toBe(true);
    flat.rewards = ["atk"];
    expect(flat.choose(flat.offerId, "atk")).toBe(true);
  }
  expect(flat.phase).toBe("boss");
  expect(flat.slots[0]).toEqual({ id: "wave", level: 1, remaining: 0, total: 0 });
  expect(flat.slots[0]?.mutation).toBeUndefined();
  expect(flat.gold).toBe(coins.clear * 5);
});
