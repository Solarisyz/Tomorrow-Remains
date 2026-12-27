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

it("庭院三关和教学楼两关各结算一次奖励与共鸣，第五次后才进入 Boss 阶段", () => {
  const run = opening();
  expect(gardenRewards).toHaveLength(skyGardenMaps.length);
  const route = [...gardenRewards, schoolRewards.corridor, schoolRewards.classroom, schoolRewards.lab];
  expect(route).toEqual([1, 2, 3, 4, null, 5]);
  expect([schoolRewards.entrance, schoolRewards.stable]).toEqual([null, null]);
  let rewards = 0;
  for (const reward of route) {
    run.resetEncounter();
    if (reward !== null) {
      expect(run.clear(reward)).toBe(true);
      expect(run.clear(reward)).toBe(false);
      const token = run.offerId;
      expect(run.choose(token, "atk")).toBe(true);
      expect(run.choose(token, "gold")).toBe(false);
      expect(run.canAttune).toBe(true);
      const path = reward <= 3 ? "star" : "shade";
      const before = run.ranks[path];
      const attunement = run.offerId;
      expect(run.attune(attunement, path)).toBe(true);
      expect(run.ranks[path]).toBe(before + 1);
      expect(run.attune(run.offerId, path)).toBe(false);
      expect(run.depart(attunement)).toBeUndefined();
      const departure = run.offerId;
      expect(run.depart(departure)).toBe(reward === 5 ? "boss" : "battle");
      expect(run.depart(departure)).toBeUndefined();
      expect(run.clear(reward)).toBe(false);
      rewards++;
    }
    expect(run.gold).toBe(30 * rewards);
  }
  expect(rewards).toBe(5);
  expect(run.ranks).toEqual({ blade: 0, star: 4, shade: 2 });
  expect(run.gold).toBe(150);
  expect(run.phase).toBe("boss");
  expect(run.clear(6)).toBe(false);
});

it("通讯与切图重建控制器，保留双槽等级、生命上限、伤势、金币和防御", () => {
  const run = opening();
  run.clear(1);
  expect(run.choose(run.offerId, { id: "dash" })).toBe(true);
  expect(run.attune(run.offerId, "shade")).toBe(true);
  expect(run.depart(run.offerId)).toBe("battle");
  for (const stage of [2, 3]) {
    expect(run.clear(stage)).toBe(true);
    expect(run.choose(run.offerId, stage === 2 ? "atk" : "gold")).toBe(true);
    expect(run.attune(run.offerId, "star")).toBe(true);
    expect(run.depart(run.offerId)).toBe("battle");
  }
  expect(run.openRestShop()).toBe(true);
  run.swap();
  run.stock = ["chip"];
  expect(run.buy(run.offerId, "chip", { id: "wave" })).toBe(true);
  expect(run.closeShop(run.offerId)).toBe(true);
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
    expect(c.run.gold).toBe(60);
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

it("教学楼直达免费抽取，不补发庭院三次奖励，稳定区预览不进入强化流程", () => {
  const run = opening("school");
  expect(run.stage).toBe(4);
  expect(run.clear(1)).toBe(false);
  expect(run.gold).toBe(0);
  for (const stage of [4, 5]) {
    expect(run.clear(stage)).toBe(true);
    expect(run.choose(run.offerId, "atk")).toBe(true);
    expect(run.attune(run.offerId, "shade")).toBe(true);
    expect(run.depart(run.offerId)).toBe(stage === 4 ? "battle" : "boss");
  }
  expect(run.gold).toBe(60);
  expect(run.phase).toBe("boss");
  const preview = new ExpeditionRun("stable", () => 0);
  expect(preview.stage).toBe(6);
  expect(preview.phase).toBe("opening");
  expect(preview.choices).toHaveLength(3);
  expect(preview.choose(preview.offerId, { id: preview.choices[0] })).toBe(true);
  expect(preview.phase).toBe("boss");
  expect(preview.gold).toBe(0);
  expect(preview.clear(6)).toBe(false);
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
