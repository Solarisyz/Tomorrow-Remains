import { expect, it } from "vitest";
import { CombatController } from "../../src/combat/CombatController";
import { DamageResolver } from "../../src/combat/DamageResolver";
import { floatingSchool } from "../../src/config/floatingSchool";
import { gardenCombat, skyGardenMaps } from "../../src/config/skyGarden";
import { SchoolTerrain } from "../../src/levels/SchoolTerrain";
import { ExpeditionRun, gardenRewards, schoolRewards } from "../../src/upgrades/ExpeditionRun";

function opening(start: "garden" | "school" = "garden") {
  const run = new ExpeditionRun(start, () => 0);
  expect(run.choose(run.offerId, { id: "wave" })).toBe(true);
  return run;
}

it("六张战斗地图恰好四次结算，途中切图和重复提交不增加收益", () => {
  const run = opening();
  expect(gardenRewards).toHaveLength(skyGardenMaps.length);
  const route = [...gardenRewards, schoolRewards.corridor, schoolRewards.classroom, schoolRewards.lab];
  expect(route).toEqual([1, null, 2, 3, null, 4]);
  expect([schoolRewards.entrance, schoolRewards.stable]).toEqual([null, null]);
  let shops = 0;
  for (const reward of route) {
    run.resetEncounter();
    if (reward !== null) {
      expect(run.clear(reward)).toBe(true);
      expect(run.clear(reward)).toBe(false);
      const token = run.offerId;
      expect(run.choose(token, "atk")).toBe(true);
      expect(run.choose(token, "gold")).toBe(false);
      expect(run.phase).toBe("shop");
      shops++;
      const shop = run.offerId;
      expect(run.depart(shop)).toBe(reward === 4 ? "boss" : "battle");
      expect(run.depart(shop)).toBeUndefined();
      expect(run.clear(reward)).toBe(false);
    }
    expect(run.gold).toBe(30 * shops);
  }
  expect(shops).toBe(4);
  expect(run.gold).toBe(120);
  expect(run.phase).toBe("boss");
  expect(run.clear(5)).toBe(false);
});

it("通讯与切图重建控制器，保留双槽等级、生命上限、伤势、金币和防御", () => {
  const run = opening();
  run.clear(1);
  expect(run.choose(run.offerId, { id: "dash" })).toBe(true);
  run.swap();
  run.depart(run.offerId);
  run.clear(2);
  expect(run.choose(run.offerId, "gold")).toBe(true);
  run.stock = ["chip"];
  expect(run.buy(run.offerId, "chip", { id: "wave" })).toBe(true);
  run.depart(run.offerId);
  run.stats.set("module", { hp: 25, def: 25 });
  run.hp.resize(run.stats.value.hp, 25);
  run.hp.takeDamage({ amount: 20 });
  run.slots[0]!.remaining = 3;
  run.stats.set("boost", { haste: 0.4 }, {}, 4);
  run.shield = 12;
  for (const area of ["entrance", "schoolArrival", "corridor"]) {
    run.resetEncounter();
    const c = new CombatController(undefined, run);
    expect(c.run.hp.state, area).toEqual({ max: 145, current: 125 });
    expect(c.run.gold).toBe(30);
    expect(c.run.slots).toEqual([
      { id: "dash", level: 1, remaining: 0, total: 0 },
      { id: "wave", level: 2, remaining: 0, total: 0 },
    ]);
    expect(c.run.stats.remaining("boost")).toBe(0);
    expect(c.run.shield).toBe(0);
    expect(c.skills.bolts).toEqual([]);
    expect(c.comboIndex).toBe(0);
  }
  run.shield = 5;
  const hit = run.receiveDamage(new DamageResolver(), 10, "school-guard");
  expect(hit).toMatchObject({ sourceId: "school-guard", applied: 3, absorbed: 5 });
  expect(run.hp.state.current).toBe(122);
});

it("教学楼直达免费抽取，不补发前两次奖励，稳定区预览不进入强化流程", () => {
  const run = opening("school");
  expect(run.stage).toBe(3);
  expect(run.clear(1)).toBe(false);
  expect(run.gold).toBe(0);
  for (const stage of [3, 4]) {
    expect(run.clear(stage)).toBe(true);
    run.choose(run.offerId, "atk");
    run.depart(run.offerId);
  }
  expect(run.gold).toBe(60);
  expect(run.phase).toBe("boss");
  const preview = new ExpeditionRun("stable", () => 0);
  expect(preview.stage).toBe(5);
  expect(preview.phase).toBe("opening");
  expect(preview.choices).toHaveLength(3);
  expect(preview.choose(preview.offerId, { id: preview.choices[0] })).toBe(true);
  expect(preview.phase).toBe("boss");
  expect(preview.gold).toBe(0);
  expect(preview.clear(5)).toBe(false);
});

it("退出使旧商店失效，新出勤不继承金币、增益、生命损失和技能", () => {
  const old = opening();
  old.hp.takeDamage({ amount: 20 });
  old.clear(1);
  old.choose(old.offerId, "gold");
  const token = old.offerId;
  old.end();
  expect(old.buy(token, "small")).toBe(false);
  expect(old.depart(token)).toBeUndefined();
  expect(old.stock).toEqual([]);
  const fresh = new ExpeditionRun();
  expect(fresh.runId).not.toBe(old.runId);
  expect(fresh.phase).toBe("opening");
  expect(fresh.stage).toBe(1);
  expect(fresh.hp.state.current).toBe(gardenCombat.health);
  expect(fresh.gold).toBe(0);
  expect(fresh.slots).toEqual([undefined, undefined]);
});

it("教学楼剑气用地形边界判断，断口和场外阻挡，南侧步道通行", () => {
  const { bounds, barriers } = floatingSchool.corridor;
  const terrain = new SchoolTerrain(bounds, barriers);
  expect(terrain.blocked({ x: 530, y: 385 })).toBe(true);
  expect(terrain.blocked({ x: 530, y: 550 })).toBe(false);
  expect(terrain.blocked({ x: 530, y: 625 })).toBe(true);
});
