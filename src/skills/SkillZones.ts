import type { Point } from "../core/contracts";
import type { CombatTarget } from "../combat/CombatTypes";
import type { DamageResolver } from "../combat/DamageResolver";
import type { reactionNames } from "../config/resonance";
import { skills, type Skill } from "../config/build";
import type { RunState } from "../upgrades/RunState";

export type CircleId = "spin" | "shield" | "gravity" | "counter" | "thunder" | "explosion" | "quake" | "aftercut";
type Circle = { id: CircleId; center: Point; radius: number };
export type SkillArea = (
  | { id: "dash"; from: Point; to: Point; radius: number }
  | { id: "wave"; variant?: "starlight" | "boost"; origin: Point; aim: Point; launch: number; from: number; to: number }
  | Circle
) & { covered: string[] };

type Pulse = Circle & { delay: number; power: number; core?: boolean; pull?: boolean; chain?: Map<string, number> };
type Field = Circle & { remaining: number };
export const along = (p: Point, dir: Point, length: number) => ({ x: p.x + dir.x * length, y: p.y + dir.y * length });
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// 延迟落雷、破盾和反击都在战斗更新中结算，命中回调中不递归修改敌人列表。
export class SkillZones {
  readonly pending: Pulse[] = [];
  readonly flashes: (Circle & { age: number; instance: number; core?: boolean })[] = [];
  field?: Field;
  readonly paralyzed = new Map<CombatTarget, number>();
  blocked = (_point: Point) => false;
  areas?: SkillArea[];

  constructor(private readonly run: RunState, private readonly damage: DamageResolver) {}

  // 地形挡住落点时停在障碍前，避免领域跨墙生效。
  project(origin: Point, aim: Point, reach: number) {
    let point = { ...origin };
    for (let i = 4; i < reach + 4; i += 4) {
      const next = along(origin, aim, Math.min(i, reach));
      if (this.blocked(next)) break;
      point = next;
    }
    return point;
  }

  private visible(center: Point, point: Point) {
    const d = distance(center, point);
    if (!d) return true;
    const dir = { x: (point.x - center.x) / d, y: (point.y - center.y) / d };
    return distance(center, this.project(center, dir, d)) + 1e-6 >= d;
  }

  bonus(point: Point, id?: Skill) {
    const f = this.field;
    if (!f || distance(f.center, point) > f.radius || !this.visible(f.center, point)) return 1;
    const sword = id && skills[id].tags.some(tag => tag === "剑术");
    return skills.gravity.expose + (sword ? skills.gravity.swordBonus : 0);
  }

  strike(id: Skill | keyof typeof reactionNames, instance: number, seen: Set<string>, t: CombatTarget, power: number, segment = 0) {
    return this.damage.hit({
      sourceId: id, instance, segment, kind: "skill",
      multiplier: power * this.bonus(t.position, id in skills ? id as Skill : undefined), stats: this.run.stats.value,
    }, t, seen);
  }

  circle(area: Circle, targets: readonly CombatTarget[], hit: (target: CombatTarget, d: number) => void) {
    const { center, radius } = area;
    const covered = this.areas && new Array<string>();
    if (covered) this.areas?.push({ ...area, center: { ...center }, covered });
    for (const t of targets) {
      const d = distance(t.position, center);
      if (d > radius || (area.id !== "spin" && !this.visible(center, t.position))) continue;
      covered?.push(t.id);
      hit(t, d);
    }
  }

  advance(dt: number) {
    if (this.areas) this.areas.length = 0;
    if (this.field && (this.field.remaining -= dt) <= 0) this.field = undefined;
    for (const [target, time] of this.paralyzed) {
      if (time <= dt || !target.health.current) this.paralyzed.delete(target);
      else this.paralyzed.set(target, time - dt);
    }
    for (const flash of this.flashes) flash.age += dt;
    while (this.flashes.length && this.flashes[0].age >= 0.32) this.flashes.shift();
    for (const pulse of this.pending) pulse.delay -= dt;
  }

  resolve(targets: readonly CombatTarget[]) {
    // 持续吸附包括后来进入领域的敌人，不重复结算伤害。
    const field = this.field;
    if (field) {
      for (const t of targets) {
        if (t.pull && t.health.current > 0 && distance(t.position, field.center) <= field.radius &&
            this.visible(field.center, t.position)) t.pull(field.center);
      }
    }
    for (let i = 0; i < this.pending.length;) {
      const pulse = this.pending[i];
      if (pulse.delay > 1e-9) { i++; continue; }
      this.pending.splice(i, 1);
      const { id, power, core } = pulse;
      const instance = this.damage.next(), seen = new Set<string>();
      this.flashes.push({ ...pulse, age: 0, instance });
      this.circle(pulse, targets, (t, d) => {
        const factor = core && d <= skills.thunder.core ? skills.thunder.corePower : 1;
        const hit = this.strike(id === "explosion" ? "wave" : id, instance, seen, t, power * factor);
        if (!hit?.applied || hit.defeated) return;
        if (pulse.pull) t.pull?.(pulse.center);
        // 三道落雷共享本次施法的计数表，按敌人分别累计。
        if (pulse.chain && t.knockback && !hit.guarded) {
          const count = (pulse.chain.get(t.id) ?? 0) + 1;
          pulse.chain.set(t.id, count);
          if (count === 3) {
            t.knockback(pulse.center, 0, skills.thunder.paralysis);
            this.paralyzed.set(t, skills.thunder.paralysis);
          }
        }
      });
    }
  }
}
