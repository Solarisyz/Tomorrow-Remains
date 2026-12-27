import { expect, it } from "vitest";
import { TrainingMeter } from "../../src/combat/TrainingMeter";
import type { Hit } from "../../src/combat/DamageResolver";
import { ExpeditionRun } from "../../src/upgrades/ExpeditionRun";
import { TrainingRun, loadout } from "../../src/upgrades/TrainingRun";
import { coins } from "../../src/config/build";

it("出勤只复制技能、常驻修正和共鸣，试招不消耗商店报价，重置不叠加疾风", () => {
  const r = new ExpeditionRun("garden",() => 0);
  r.choose(r.offerId,{ id:"spin" });
  r.clear(1);
  r.choose(r.offerId,"gold");
  r.clear(2);
  r.rewards = ["blade"];
  r.choose(r.offerId,"blade");
  expect(r.clear(3)).toBe(true);
  expect(r.choose(r.offerId,"atk")).toBe(true);
  expect(r.openRestShop()).toBe(true);
  r.stats.set("boost",{ haste:0.3 },{},5);
  r.hp.takeDamage({ amount:12 });
  Object.assign(r.slots[0]!,{ level:3, mutation:"b", remaining:2, total:6 });
  const token = r.offerId;
  const snapshot = loadout(r);
  const t = new TrainingRun(snapshot);
  expect(t.slots[0]).toMatchObject({ id:"spin",level:3,mutation:"b",remaining:0 });
  expect(t.slots[1]).toBeUndefined();
  expect(t.stats.value.haste).toBeCloseTo(1.18);
  expect(t.stats.remaining("boost")).toBe(0);
  expect(t.hp.state).toEqual({ current:120,max:120 });
  expect(t.gold).toBe(0);
  t.adjust("hp",1); t.adjust("blade",-1);
  expect(t.stats.value.haste).toBeCloseTo(1.18);
  t.adjust("blade",-1);
  t.slots[0]!.mutation = "a";
  expect(t.hp.state.max).toBe(145);
  expect(t.stats.value.haste).toBe(1);
  expect(r.hp.state.current).toBe(108);
  expect(r.slots[0]).toMatchObject({ mutation:"b",remaining:2 });
  expect(r.stats.value.haste).toBeCloseTo(1.48);
  expect(r.offerId).toBe(token);
  expect(r.gold).toBe(coins.clear * 3 + coins.reward);
  t.restore(); t.restore();
  expect(t.stats.value.haste).toBeCloseTo(1.18);
  expect(t.slots[0]?.mutation).toBe("b");
  expect(t.hp.state.max).toBe(120);
  expect(r.closeShop(token)).toBe(true);
});

it("训练加点遵循实战上限，可撤下共鸣重新组合，满档后点击不超限", () => {
  const t = new TrainingRun();
  for (let i=0;i<12;i++) {
    t.adjust("blade",1);
    t.adjust("cdr",1);
    t.adjust("atk",1);
  }
  for (let i = 0; i < 4; i++) t.adjust("shade",1);
  for (let i = 0; i < 4; i++) t.adjust("star",1);
  expect(t.ranks).toEqual({ blade:4, star:3, shade:4 });
  expect(t.stats.value.cdr).toBe(0.4);
  expect(t.stats.value.atk).toBe(64);
  t.adjust("blade",-1); t.adjust("star",1);
  expect(t.ranks).toEqual({ blade:3, star:4, shade:4 });
  t.restore();
  expect(t.spent).toBe(0);
  expect(t.stats.value.atk).toBe(24);
  expect(t.slots.map(s=>s?.id)).toEqual(["dash","spin"]);
});

it("木桩统计按实际伤害分类和五秒滚动，重置保留上一轮峰值", () => {
  const m = new TrainingMeter();
  const hit = (kind: Hit["kind"],sourceId: string,applied: number,critical = false) =>
    m.record({ kind,sourceId,applied,critical,absorbed:0,segment:1,instance:1,targetId:"dummy",
      defeated:false,health:{current:1,max:1000} });
  hit("normal","flash_thrust",32);
  m.update(1.5);
  hit("skill","quake",23);
  hit("skill","wave",58,true);
  hit("enemy","foe",55);
  hit("normal","slash_3_heavy",0,true);
  expect(m).toMatchObject({ total:113,hits:3,normal:32,echo:23,skill:58,critical:1 });
  expect(m.dps).toBeCloseTo(22.6);
  m.update(3.5);
  expect(m.dps).toBeCloseTo(16.2);
  m.update(2);
  expect(m.dps).toBe(0);
  m.reset(); m.reset();
  expect(m.previous).toEqual({ total:113,peak:22.6 });
  expect(m.total).toBe(0);
});

it("训练暴击可固定序列、只保留必暴或全暴击，重开恢复实战随机", () => {
  const t = new TrainingRun();
  expect(t.rollMode).toBe("实战");
  t.cycleRollMode();
  const sequence = Array.from({ length: 32 }, () => t.roll());
  expect(new Set(sequence).size).toBe(sequence.length);
  expect(sequence.every(n => n >= 0 && n < 1)).toBe(true);
  t.resetEncounter();
  expect(Array.from({ length: 32 }, () => t.roll())).toEqual(sequence);
  t.cycleRollMode();
  expect(t.roll()).toBeGreaterThanOrEqual(0.8);
  expect(t.roll()).toBeLessThan(1);
  t.cycleRollMode();
  expect(t.roll()).toBe(0);
  t.cycleRollMode();
  expect(t.rollMode).toBe("实战");
  expect(new TrainingRun(loadout(t)).rollMode).toBe("实战");
});

it("整备与训练复用技能实战冷却，属性上限和不同等级均生效", () => {
  const t = new TrainingRun();
  t.adjust("cdr",1);
  expect(t.cooldown("wave",2)).toBeCloseTo(3.6);
  expect(t.cooldown("dash",2)).toBeCloseTo(3.6);
  for (let i = 0; i < 8; i++) t.adjust("cdr",1);
  expect(t.cooldown("dash",3)).toBeCloseTo(2.1);
});

it("十一阶出勤完整携入试招，撤点和还原不影响登顶状态", () => {
  const r = new ExpeditionRun("garden", () => 0.99);
  r.choose(r.offerId,{ id:r.choices[0] });
  for (const path of ["blade","star","shade","star","shade"] as const) {
    expect(r.clear(r.stage)).toBe(true);
    expect(r.choose(r.offerId,path)).toBe(true);
  }
  expect(r.phase).toBe("boss");
  expect(r.previewResonance("blade")).toEqual({current:3,target:4});
  const t = new TrainingRun(loadout(r));
  expect(t.spent).toBe(11);
  expect(t.canAdjust("blade",1)).toBe(false);
  t.adjust("star",-1);
  expect(t.spent).toBe(10);
  expect(t.canAdjust("blade",1)).toBe(true);
  t.restore();
  expect(t.ranks).toEqual({blade:3,star:4,shade:4});
  expect(t.ranks).toEqual(r.startBossAttempt().ranks);
});
