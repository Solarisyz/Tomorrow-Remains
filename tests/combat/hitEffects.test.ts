import { expect, it, vi } from "vitest";
import { DamageResolver } from "../../src/combat/DamageResolver";
import { impactStyle } from "../../src/combat/HitEffects";
import { Health } from "../../src/core/Health";
import { initial } from "../../src/player/PlayerStats";

const normal = { kind: "normal", segment: 1, critical: false, absorbed: 0, defeated: false } as const;
const right = { x: 1, y: 0 };

it("上挑火花始终向上散开，横向分量跟随锁定方向", () => {
  for (let i = 0; i < 8; i++) {
    const x = Math.cos(i * Math.PI / 4);
    const facing = { x, y: Math.sin(i * Math.PI / 4) };
    const { angle } = impactStyle({ ...normal, segment: 2 }, facing);
    expect(Math.sin(angle)).toBeLessThan(0);
    if (Math.abs(x) > 0.01) expect(Math.sign(Math.cos(angle))).toBe(Math.sign(x));
  }
});

it("暴击、格挡和击杀独立于动作段数，飞行技能不会触发下劈震屏", () => {
  const heavy = { ...normal, segment: 3, critical: true, defeated: true };
  expect(impactStyle(heavy, right)).toMatchObject({ stage: 3, critical: true, kill: true });
  expect(impactStyle({ ...heavy, kind: "skill" }, right).stage).toBe(0);
  expect(impactStyle({ ...normal, critical: true }, right).stage).toBe(1);
  expect(impactStyle({ ...heavy, guarded: true }, right)).toMatchObject({ shield: true, critical: true });
  expect(impactStyle({ ...normal, absorbed: 8 }, right).shield).toBe(true);
});

it("目标销毁前保存命中位置，同段重复命中不重复通知，保留实际伤害和盾挡信息", () => {
  const notify = vi.fn();
  const resolver = new DamageResolver(() => 0, notify);
  const hp = new Health(5);
  const target = {
    id: "guard", position: { x: 110, y: 75 },
    get health() { return hp.state; },
    takeDamage() {
      this.position.x = -1000;
      return { ...hp.takeDamage({ amount: 10 }), guarded: true };
    },
  };
  const strike = { ...normal, instance: resolver.next(), sourceId: "thrust", multiplier: 1, stats: initial };
  const seen = new Set<string>();
  resolver.hit(strike, target, seen);
  resolver.hit(strike, target, seen);
  expect(notify).toHaveBeenCalledTimes(1);
  expect(notify).toHaveBeenCalledWith(
    expect.objectContaining({ critical: true, guarded: true, defeated: true, applied: 5 }),
    { x: 110, y: 75 },
  );
});
