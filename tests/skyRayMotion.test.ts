import { describe, expect, it, vi } from "vitest";
import { roof, skyRay as cfg } from "../src/config/skyRay";
import { SkyRay } from "../src/enemies/SkyRay";
import { capsule, fanCharge, outerTide, sweepEdge, tideBolt } from "../src/enemies/SkyRayEffects";
import { SkyRayMotion, wingJoints, wingTip } from "../src/enemies/SkyRayMotion";
import { along, closestOnSegment, distance, polar, safeInWave } from "../src/levels/Rooftop";

describe("巡空鳐的招式动作与范围提示", () => {
  it.each([0, 1] as const)("阶段 %i 的翼尖与地面扫击亮边同时换向", phase => {
    function sample(dx: number) {
      const ray = new SkyRay(() => 0.75);
      const motion = new SkyRayMotion();
      const player = { x: roof.ray.x + dx, y: roof.ray.y + 80 };
      const hurt = vi.fn();
      ray.phase = phase;
      ray.update(cfg.grace, player, hurt);
      ray.update(cfg.wing.lift, player, hurt);
      const start = wingTip(motion.sample(ray), -ray.side);
      ray.update(cfg.wing.warning, player, hurt);
      ray.update(cfg.wing.active * 0.42, player, hurt);
      const mid = wingTip(motion.sample(ray), -ray.side);
      ray.update(cfg.wing.active * 0.5, player, hurt);
      const end = wingTip(motion.sample(ray), -ray.side);
      const edge = [0, 0.5, 1].map(t => sweepEdge(ray, t));
      for (const point of edge) expect(distance(roof.ray, point)).toBeCloseTo(cfg.wing.radius[phase]);
      expect((mid.x - start.x) * Math.sign(dx)).toBeGreaterThan(0);
      expect(start.y).toBeLessThan(mid.y);
      expect(end.y).toBeGreaterThan(mid.y);
      expect((edge[0].x - edge[2].x) * Math.sign(dx)).toBeGreaterThan(0);
      return [start, mid, end, ...edge];
    }
    const left = sample(-30), right = sample(30);
    left.forEach(({ x, y }, i) => {
      expect(x + right[i].x).toBeCloseTo(2 * roof.ray.x);
      expect(y).toBeCloseTo(right[i].y);
    });
  });

  it("扇射收翼和开翼衔接时保留聚光，出手才清空", () => {
    const ray = new SkyRay(() => 0.95);
    const hurt = vi.fn();
    ray.update(cfg.grace, roof.player, hurt);
    ray.update(cfg.fan.windup - 0.001, roof.player, hurt);
    expect(fanCharge(ray)).toBeCloseTo(1);
    ray.update(0.002, roof.player, hurt);
    expect(ray.action).toBe("open");
    expect(fanCharge(ray)).toBe(1);
    ray.update(cfg.fan.open, roof.player, hurt);
    expect(ray.feathers).toHaveLength(cfg.fan.count[0]);
    expect(fanCharge(ray)).toBe(0);
  });

  it("掠击和火带的预警轮廓包住两端的判定圆", () => {
    for (const angle of [0, Math.PI / 2, -2.45]) {
      for (const radius of [cfg.rush.radius, cfg.rush.fire.radius]) {
        const start = roof.ray, end = along(start, angle, 230);
        const outline = capsule(start, end, angle, radius);
        for (const point of outline) {
          expect(distance(point, closestOnSegment(start, end, point))).toBeCloseTo(radius);
        }
        for (const cap of [along(start, angle, -radius), along(end, angle, radius)]) {
          expect(outline.some(p => distance(p, cap) < 1e-6)).toBe(true);
        }
      }
    }
  });

  it("掠击结束后从压翼姿态逐渐回升，收势轨迹不随采样频率变化", () => {
    const recover = (hz: number) => {
      const ray = new SkyRay(() => 0);
      const motion = new SkyRayMotion();
      const hurt = vi.fn();
      ray.update(cfg.grace, roof.player, hurt);
      ray.update(cfg.rush.windup, roof.player, hurt);
      ray.update(ray.duration - 0.01, roof.player, hurt);
      const before = motion.sample(ray);
      ray.update(0.012, roof.player, hurt);
      expect(ray.action).toBe("rest");
      expect(motion.sample(ray).pose.glide).toBe(before.pose.glide);
      for (let i = 0; i < hz / 6; i++) {
        ray.update(1 / hz, roof.player, hurt);
        motion.sample(ray);
      }
      const mid = motion.sample(ray);
      expect(mid.pose.glide).toBeGreaterThan(0);
      expect(mid.pose.glide).toBeLessThan(1);
      ray.update(0.22, roof.player, hurt);
      const after = motion.sample(ray);
      expect(after.pose.glide).toBe(0);
      expect(after.center.y).toBeLessThan(before.center.y);
      return wingJoints(mid.pose, 1);
    };
    const ref = recover(30);
    for (const hz of [60, 144]) {
      const actual = recover(hz);
      expect(actual.tip).toBeCloseTo(ref.tip);
      expect(actual.y).toBeCloseTo(ref.y);
    }
  });

  it("四波潮汐的放电路径均避开安全瓣", () => {
    cfg.tide.waves.forEach((_, wave) => {
      for (let sector = 0; sector < cfg.tide.petals; sector++) {
        for (const time of [0, 0.17, 1, 2.58]) {
          const path = tideBolt(wave, sector, time);
          expect(path.every(point => !safeInWave(point, wave))).toBe(true);
        }
      }
    });
  });

  it("外圈电弧和弧尾在四波的预警与放电期间均留在危险环带内", () => {
    cfg.tide.waves.forEach(({ outer }, wave) => {
      for (const flash of [false, true]) {
        for (const p of [0, 0.25, 0.5, 0.8, 1]) {
          const { path, tails } = outerTide(wave, 3 + p, p, flash);
          const inRing = (point: typeof path[number]) => {
            const { r } = polar(point);
            return r > outer && r < roof.edge;
          };
          // 投影后的两点之间是直线，连线中点也应避开安全瓣。
          for (const line of [[...path, path[0]], ...tails]) {
            expect(line.every((a, i) => {
              const b = line[i + 1] ?? a;
              return inRing(a) && inRing({ x: (a.x + b.x)/2, y: (a.y + b.y)/2 });
            })).toBe(true);
          }
          tails.forEach((tail, i) => {
            expect(distance(tail[tail.length - 1], path[i * path.length / tails.length])).toBeLessThan(1e-6);
          });
        }
      }
    });
  });

  it("外圈向内蓄力，在放电瞬间连续衔接并向外扩散", () => {
    cfg.tide.waves.forEach((_, wave) => {
      const charged = outerTide(wave, 4, 1, false);
      const impact = outerTide(wave, 4, 0, true);
      expect(impact).toEqual(charged);
      expect(outerTide(wave, 3, 0, false).radius).toBeGreaterThan(charged.radius);
      expect(outerTide(wave, 4.2, 0.8, true).radius).toBeGreaterThan(impact.radius);
    });
  });
});
