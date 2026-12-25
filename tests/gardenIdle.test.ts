import { describe, expect, it } from "vitest";
import { gardenAwareness, gardenCenter, gardenIdle } from "../src/config/skyGarden";
import { GardenAwareness } from "../src/enemies/GardenAwareness";
import { GardenIdleMotion } from "../src/enemies/GardenIdleMotion";
import { GardenNavigation } from "../src/levels/GardenNavigation";

const open = new GardenNavigation([".......", ".......", ".......", ".......", "......."]);
const home = gardenCenter([3, 2]);
const vacant = () => true;

describe("空中庭院异种待机", () => {
  it("同一时间可以分别停留、来回徘徊和漫游", () => {
    const pause = new GardenIdleMotion("b", home, 0, () => 0.21);
    const pace = new GardenIdleMotion("s", home, 0, () => 0.40);
    const roam = new GardenIdleMotion("d", home, 0, () => 0.77);
    expect(pause.update(900, home, open, vacant)).toBeUndefined();
    const first = pace.update(900, home, open, vacant);
    expect(first?.target.y).toBe(home.y);
    expect(first?.target.x).toBeLessThan(home.x);
    expect(pace.update(1650, first!.target, open, vacant)).toBeUndefined();
    expect(pace.update(1750, first!.target, open, vacant)).toBeUndefined();
    const second = pace.update(2090, first!.target, open, vacant);
    expect(second?.target.x).toBeGreaterThan(home.x);
    expect(second?.target.y).toBe(home.y);
    const destination = roam.update(900, home, open, vacant)?.target;
    expect(destination?.y).toBeLessThan(home.y);
    expect(Math.hypot(destination!.x - home.x, destination!.y - home.y)).toBeLessThan(gardenIdle.profile.d.radius);
  });

  it("离出生区域太远时先归位，活动区内找不到空位时停留", () => {
    const idle = new GardenIdleMotion("d", home, 0, () => 0.77);
    const pushed = gardenCenter([0, 2]);
    idle.resume(2000);
    expect(idle.update(2200, pushed, open, vacant)).toBeUndefined();
    expect(idle.update(2800, pushed, open, vacant)?.target).toEqual(home);
    const blocked = new GardenIdleMotion("d", home, 0, () => 0.77);
    expect(blocked.update(900, home, open, () => false)).toBeUndefined();
  });
});

describe("异种警戒", () => {
  it("近距离看见玩家才激活，越过警戒边界时保留追击，远离一段时间才脱战", () => {
    const awareness = new GardenAwareness();
    const observers = [{ position: { x: 0, y: 0 }, group: 0 }, { position: { x: 500, y: 0 }, group: 1 }];
    awareness.update(0, { x: 120, y: 0 }, observers, () => false);
    expect(awareness.isAlert(0)).toBe(false);
    awareness.update(100, { x: 120, y: 0 }, observers, vacant);
    expect(awareness.isAlert(0)).toBe(true);
    expect(awareness.isAlert(1)).toBe(false);
    awareness.update(500, { x: 250, y: 0 }, observers, () => false);
    awareness.update(500 + gardenAwareness.abandonMs - 1, { x: 390, y: 0 }, observers, () => false);
    expect(awareness.isAlert(0)).toBe(true);
    awareness.update(500 + gardenAwareness.abandonMs, { x: 390, y: 0 }, observers, () => false);
    expect(awareness.isAlert(0)).toBe(false);
    expect(awareness.isAlert(1)).toBe(false);
  });
});
