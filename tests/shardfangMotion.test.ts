import { describe, expect, it } from "vitest";
import { paw, project, ShardfangMotion } from "../src/enemies/ShardfangMotion";
import { gardenMonsters } from "../src/config/skyGarden";

const origin = { x: 0, y: 0 };
const right = { x: 1, y: 0 };

describe("晶爪兽方向与动作", () => {
  it("八方向锁定后，扑击和收势沿用同一肩轴", () => {
    for (let i = 0; i < 8; i++) {
      const theta = i * Math.PI / 4;
      const dir = { x: Math.cos(theta), y: Math.sin(theta) };
      const m = new ShardfangMotion(origin, 0, 0);
      const ready = m.sample(680, origin, "windup", gardenMonsters.s.windupMs, dir);
      const start = m.sample(680, origin, "lunge", 0, dir, 360);
      expect(start.height).toBeCloseTo(ready.height);
      expect(start.charge).toBe(1);
      const air = m.sample(860, origin, "lunge", 180, dir, 360);
      const down = m.sample(1040, origin, "recover", 0, dir);
      const land = m.sample(1140, origin, "recover", 100, dir);
      const rest = m.sample(1600, origin, "recover", 560, dir);
      for (const pose of [ready, air, down, land, rest]) {
        expect(pose.dir.x).toBeCloseTo(dir.x);
        expect(pose.dir.y).toBeCloseTo(dir.y);
      }
      expect(air.air).toBeCloseTo(1);
      expect(air.reach).toBeGreaterThan(down.reach);
      expect(land.height).toBeLessThan(rest.height);
      expect(rest.reach).toBe(0);
      const a = project(dir, 0, 10, 0), b = project(dir, 0, -10, 0);
      expect(a.x + b.x).toBeCloseTo(0);
      expect(a.y + b.y).toBeCloseTo(0);
    }
  });

  it("步相由路程决定，斜对角的两爪同步抬起，停步时保留方向", () => {
    for (const hz of [30, 60, 144]) {
      const m = new ShardfangMotion(origin, 0, 0);
      const at = { x: 63.75, y: 0 };
      for (let i = 1; i <= hz; i++) {
        m.sample(1000*i/hz, { x: at.x*i/hz, y: 0 }, "hunt", 0, right);
      }
      const pose = m.sample(1000, at, "hunt", 0, right);
      expect(pose.step).toBeCloseTo(Math.PI * 2.5);
      for (const front of [1,-1]) {
        const foot = paw(pose, front, front);
        const ground = project(right, 0, front*18, 6);
        expect(foot.y).toBeLessThan(ground.y);
        expect(paw(pose,front,-front).y).toBeCloseTo(project(right,0,-front*18,6).y);
      }
      const stop = m.sample(1600, at, "idle", 0, origin);
      expect(stop.step).toBe(pose.step);
      expect(stop.pace).toBeCloseTo(0);
      expect(stop.dir.x).toBeCloseTo(1);
    }
  });

  it("硬直打断扑击，不将击退位移计为步幅", () => {
    const m = new ShardfangMotion(origin,0,0);
    const air = m.sample(160,origin,"lunge",160,right,320);
    const hit = m.sample(180,{ x: -7, y: 0 },"stun",0,right);
    expect(hit.step).toBe(air.step);
    expect(hit.air).toBe(0);
    expect(hit.reach).toBe(0);
    expect(hit.dir.x).toBeCloseTo(1);
  });
});
