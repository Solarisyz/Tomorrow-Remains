import type Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { gardenMonsters } from "../src/config/skyGarden";
import { GardenSporeVolleys } from "../src/enemies/GardenSporeVolleys";
import { SchoolTerrain } from "../src/levels/SchoolTerrain";

function makeVolleys() {
  const graphics = {
    setDepth: vi.fn().mockReturnThis(),
    clear: vi.fn().mockReturnThis(),
    lineStyle: vi.fn().mockReturnThis(),
    lineBetween: vi.fn().mockReturnThis(),
    fillStyle: vi.fn().mockReturnThis(),
    fillCircle: vi.fn().mockReturnThis(),
  };
  const scene = { add: { graphics: () => graphics } } as unknown as Phaser.Scene;
  return new GardenSporeVolleys(scene);
}

describe("garden spore damage", () => {
  const path = { origin: { x: 20, y: 40 }, direction: { x: 1, y: 0 }, length: 90 };
  const player = { x: 60, y: 45 };

  it("reports the firing monster and projectile contact only once per volley", () => {
    const volleys = makeVolleys();
    const terrain = new SchoolTerrain([0, 0, 128, 128], []);
    const hit = vi.fn();

    volleys.fire([path, path], 100, "bellflower-1");
    volleys.update(500, player, terrain, hit);
    volleys.update(600, player, terrain, hit);

    expect(hit).toHaveBeenCalledExactlyOnceWith(gardenMonsters.b.damage, "bellflower-1", { x: 60, y: 40 });
  });

  it("keeps the wall between the projectile and player from dealing damage", () => {
    const volleys = makeVolleys();
    const terrain = new SchoolTerrain([0, 0, 128, 128], [[56, 42, 64, 44]]);
    const hit = vi.fn();

    volleys.fire([path], 100, "bellflower-1");
    volleys.update(500, player, terrain, hit);

    expect(hit).not.toHaveBeenCalled();
  });
});
