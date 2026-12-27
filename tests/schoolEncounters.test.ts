import { describe, expect, it } from "vitest";
import { floatingSchool, schoolInteractionRadius, schoolTravelRadius } from "../src/config/floatingSchool";
import { gardenMonsters, prismGuard } from "../src/config/skyGarden";
import { GardenAttackCadence } from "../src/enemies/GardenAttackCadence";
import { prismShieldCovers, prismSlamContact } from "../src/enemies/prismShield";
import { SchoolTerrain } from "../src/levels/SchoolTerrain";

describe("教学楼异种分布", () => {
  it("入口没有敌群，只在教室和实验区安排棱镜卫士", () => {
    expect(floatingSchool.entrance.waves).toBeUndefined();
    const guardCount = (stage: "corridor" | "classroom" | "lab") =>
      floatingSchool[stage].waves?.flat(2).filter(([kind]) => kind === "p").length;
    expect(guardCount("corridor")).toBe(0);
    expect(guardCount("classroom")).toBe(1);
    expect(guardCount("lab")).toBe(2);
  });

  it("前坪传送锚点可以从休息站走到，两者的触发范围不重叠", () => {
    const { bounds, barriers, rest, exit, next } = floatingSchool.entrance;
    expect(next).toBe("corridor");
    if (!rest || !exit) throw Error("前坪需要休息站与正门出口");
    const terrain = new SchoolTerrain(bounds, barriers);
    expect(terrain.canStand(exit)).toBe(true);
    expect(terrain.route(rest, exit)?.at(-1)).toEqual(exit);
    expect(Math.hypot(exit.x - rest.x, exit.y - rest.y)).toBeGreaterThan(schoolInteractionRadius + schoolTravelRadius);
  });

  it("每个出生点落在可通行地面上，能从同一入口抵达", () => {
    for (const { bounds, barriers, spawn, waves } of Object.values(floatingSchool)) {
      const terrain = new SchoolTerrain(bounds, barriers);
      for (const [, x, y] of waves?.flat(2) ?? []) {
        const point = { x, y };
        expect(terrain.canStand(point)).toBe(true);
        expect(terrain.route(spawn, point)?.at(-1)).toEqual(point);
        expect(terrain.route(point, spawn)?.at(-1)).toEqual(spawn);
      }
    }
  });

  it("断口拦住直线攻击，追击从南侧步道绕行", () => {
    const { bounds, barriers } = floatingSchool.corridor;
    const terrain = new SchoolTerrain(bounds, barriers);
    const west = { x: 271, y: 385 };
    const east = { x: 990, y: 385 };
    expect(terrain.lineClear(west, east)).toBe(false);
    expect(terrain.attackPath(west, { x: 1, y: 0 }, 240, 12).length).toBe(67);
    const route = terrain.route(west, east);
    expect(route?.some(point => point.y > 504)).toBe(true);
    expect(route?.every((point, i) => terrain.canTravel(i === 0 ? west : route[i - 1], point))).toBe(true);
  });
});

describe("棱镜卫士", () => {
  it("只有攻击者位于晶盾正面扇区时才减伤", () => {
    const origin = { x: 0, y: 0 };
    const facing = { x: 1, y: 0 };
    expect(prismShieldCovers(origin, facing, { x: 60, y: 45 })).toBe(true);
    expect(prismShieldCovers(origin, facing, { x: 40, y: 60 })).toBe(false);
    expect(prismShieldCovers(origin, facing, { x: -90, y: 1 })).toBe(false);
  });

  it("盾击只覆盖实际预警的前方矩形，侧面和背面安全", () => {
    const path = { origin: { x: 0, y: 0 }, direction: { x: 1, y: 0 }, length: 94 };
    expect(prismSlamContact(path, { x: 94, y: prismGuard.halfWidth })).toEqual({ x: 94, y: 0 });
    expect(prismSlamContact(path, { x: 95, y: 0 })).toBeUndefined();
    expect(prismSlamContact(path, { x: 30, y: prismGuard.halfWidth + 1 })).toBeUndefined();
    expect(prismSlamContact(path, { x: -1, y: 0 })).toBeUndefined();
  });

  it("错开同波两名卫士的起手，也为同组攻击留出时间", () => {
    const cadence = new GardenAttackCadence();
    expect(cadence.request("p", 0, 1000)).toBe(true);
    expect(cadence.request("p", 1, 1000 + prismGuard.windupGapMs - 1)).toBe(false);
    expect(cadence.request("d", 0, 1000 + gardenMonsters.p.windupMs - gardenMonsters.d.windupMs)).toBe(false);
    expect(cadence.request("p", 1, 1000 + prismGuard.windupGapMs)).toBe(true);
  });
});
