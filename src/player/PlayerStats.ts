import config from "../config/game.json";
import { combatConfig } from "../config/combat";

export const initial = {
  hp: config.player.maxHealth,
  atk: combatConfig.baseAttack,
  def: 0,
  speed: config.player.moveSpeed,
  haste: 1,
  crit: 0.05,
  critical: 1.5,
  cdr: 0,
  normal: 0,
  skill: 0,
  bonus: 0,
  reduction: 0,
};
export type Stats = typeof initial;
export type Changes = Partial<Stats>;
const caps: Changes = { def: 100, speed: 390, haste: 1.8, crit: 0.8, critical: 3, cdr: 0.4, reduction: 1 };
type Modifier = { add: Changes; ratio: Changes; seconds?: number };

export class PlayerStats {
  private sources = new Map<string, Modifier>();
  private snapshot = Object.freeze({ ...initial });
  get value() {
    return this.snapshot;
  }

  set(id: string, add: Changes, ratio: Changes = {}, seconds?: number) {
    if (
      ![...Object.values(add), ...Object.values(ratio)].every(Number.isFinite) ||
      (seconds !== undefined && (!Number.isFinite(seconds) || seconds <= 0))
    )
      throw Error("无效属性修正");
    this.sources.set(id, { add: { ...add }, ratio: { ...ratio }, seconds });
    this.snapshot = Object.freeze(this.calculate());
  }

  copyFrom(other: PlayerStats) {
    this.sources = structuredClone(other.sources);
    this.snapshot = Object.freeze(this.calculate());
  }

  remaining(id: string) {
    return this.sources.get(id)?.seconds ?? 0;
  }

  advance(dt: number) {
    let dirty = false;
    for (const [id, m] of this.sources) {
      if (m.seconds === undefined) continue;
      m.seconds -= dt;
      if (m.seconds <= 1e-9) {
        this.sources.delete(id);
        dirty = true;
      }
    }
    if (dirty) this.snapshot = Object.freeze(this.calculate());
  }

  // 返回值可独立编辑，试招副本不持有本局的修正对象。
  modifiers() {
    return Array.from(this.sources, ([id, m]) => ({
      id, add: { ...m.add }, ratio: { ...m.ratio }, seconds: m.seconds,
    }));
  }

  permanent() {
    return this.calculate(true);
  }
  preview(add: Changes) {
    return this.calculate(true, add);
  }
  private calculate(permanent = false, extra: Changes = {}) {
    const result = { ...initial };
    for (const key of Object.keys(initial) as (keyof Stats)[]) {
      let flat = extra[key] ?? 0,
        ratio = 0;
      for (const m of this.sources.values()) {
        if (permanent && m.seconds !== undefined) continue;
        flat += m.add[key] ?? 0;
        ratio += m.ratio[key] ?? 0;
      }
      const min = key === "hp" ? 1 : key === "haste" ? 0.01 : 0;
      result[key] = Math.max(min, Math.min(caps[key] ?? Infinity, (initial[key] + flat) * (1 + ratio)));
    }
    return result;
  }
}
