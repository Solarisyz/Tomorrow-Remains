import { describe, expect, it } from "vitest";
import config from "../src/config/game.json";
import { gardenArrival, gardenCenter, gardenGrid, skyGardenMaps } from "../src/config/skyGarden";
import { gardenCrowd, gardenSteer } from "../src/enemies/gardenMonsterSteering";
import { GardenNavigation } from "../src/levels/GardenNavigation";

describe("空中庭院异种寻路", () => {
  it("东侧入口的南侧步道从屏幕底边直通演出停点", () => {
    const { tiles } = skyGardenMaps[0];
    const navigation = new GardenNavigation([...tiles]);
    const stop = gardenCenter(gardenArrival.stop);
    const edge = { x: stop.x, y: config.viewport.height - config.player.body.height / 2 };
    expect(navigation.canTravel(edge, stop)).toBe(true);
  });

  it("第一个较近邻格被池角挡住时选另一个可达邻格", () => {
    const { x, y, tileWidth, tileHeight } = gardenGrid;
    const navigation = new GardenNavigation(["..W..", ".....", ".....", "....."]);
    const from = { x: x + 2 * tileWidth - 15, y: y + tileHeight + 4 };
    const player = gardenCenter([3, 3]);
    navigation.track(player);
    expect(navigation.canTravel(from, gardenCenter([2, 1]))).toBe(false);
    expect(navigation.chase(from, player)).toEqual(gardenCenter([1, 2]));
  });

  it("绕过实心地形并在障碍拆除后更新路线", () => {
    const tiles = [".....", "..C..", "....."];
    const navigation = new GardenNavigation(tiles);
    const from = gardenCenter([1, 1]);
    const player = gardenCenter([3, 1]);
    navigation.track(player);
    expect(navigation.chase(from, player)).toEqual(gardenCenter([1, 2]));
    tiles[1] = ".....";
    navigation.invalidate();
    navigation.track(player);
    expect(navigation.chase(from, player)).toEqual(player);
  });

  it("没有可达路线时停步，保持群体让位可单独工作", () => {
    const navigation = new GardenNavigation(["..W..", "..W..", "..W.."]);
    const from = gardenCenter([1, 1]);
    const player = gardenCenter([3, 1]);
    navigation.track(player);
    expect(navigation.chase(from, player)).toBeUndefined();

    const a = { id: "a", position: from };
    const b = { id: "b", position: from };
    const first = gardenCrowd(a, [a, b]);
    const second = gardenCrowd(b, [a, b]);
    expect(first.crowded && second.crowded).toBe(true);
    expect(gardenSteer(navigation, from, undefined, first.push, 96).x).toBeLessThan(0);
    expect(gardenSteer(navigation, from, undefined, second.push, 96).x).toBeGreaterThan(0);
  });

  it("挤在池边时可沿边让位", () => {
    const navigation = new GardenNavigation(["..W..", "..W..", "..W.."]);
    const from = { ...gardenCenter([1, 1]), x: gardenGrid.x + 2 * gardenGrid.tileWidth - 12 };
    const velocity = gardenSteer(navigation, from, undefined, { x: 1, y: 0 }, 96);
    expect(velocity.x).toBeCloseTo(0);
    expect(Math.abs(velocity.y)).toBeGreaterThan(0);
  });

  it("待机路线可以绕行，同时遵守活动半径并保留玩家距离场", () => {
    const navigation = new GardenNavigation([".....", "..W..", "....."]);
    const left = gardenCenter([1, 1]);
    const right = gardenCenter([3, 1]);
    navigation.track(right);
    const firstStep = navigation.chase(left, right);
    const center = gardenCenter([2, 1]);
    expect(navigation.route(right, left, { center, radius: 65 })).toBeUndefined();
    const route = navigation.route(right, left, { center, radius: 90 });
    expect(route?.at(-1)).toEqual(left);
    expect(route?.length).toBeGreaterThan(1);
    for (const [index, point] of route?.entries() ?? []) {
      expect(navigation.canTravel(index ? route![index - 1] : right, point)).toBe(true);
    }
    expect(navigation.chase(left, right)).toEqual(firstStep);
  });
});
