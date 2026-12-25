import { combatConfig } from "../config/combat";
import { actionFacing, initialFacing } from "../core/inputState";
import { crossesCrescent } from "./CrescentShape";
import { waveLaunchDistance } from "../player/SkillPose";
import { skills, type Skill } from "../config/build";
import type { Point, InputSnapshot } from "../core/contracts";
import type { CombatTarget } from "../combat/CombatTypes";
import type { DamageResolver } from "../combat/DamageResolver";
import type { RunState } from "../upgrades/RunState";

export type SkillArea = (
  | { id: "dash"; from: Point; to: Point; radius: number }
  | { id: "spin"; center: Point; radius: number }
  | { id: "wave"; origin: Point; aim: Point; launch: number; from: number; to: number }
) & { covered: string[] };

interface Cast {
  id: Skill;
  level: number;
  time: number;
  aim: Point;
  origin: Point;
  instance: number;
  seen: Set<string>;
  fired: boolean;
  justFired?: boolean;
}
interface Bolt {
  cast: Cast;
  origin: Point;
  distance: number;
  launch: number;
  position: Point;
}
const along = (p: Point, dir: Point, length: number) => ({ x: p.x + dir.x * length, y: p.y + dir.y * length });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class SkillController {
  cast?: Cast;
  lastAim = initialFacing;
  // 仅训练营订阅。覆盖名单在去重与伤害结算前记录，保留投射物消失的最后一帧。
  private areas?: SkillArea[];
  get damageAreas(): readonly SkillArea[] { return this.areas ?? []; }
  enableRangeDebug() { this.areas = []; }
  bolts: Bolt[] = [];
  blocked = (_point: Point) => false;
  waveLaunch: (aim: Point) => number = waveLaunchDistance;
  constructor(
    readonly run: RunState,
    private readonly damage: DamageResolver,
  ) {}
  get snapshot() {
    return this.run.slots.map((slot) => {
      if (!slot) return;
      const { id, level, total, remaining } = slot;
      const base = skills[id].cd[level - 1];
      return {
        id,
        level,
        total,
        remaining,
        base,
        progress: total ? remaining / total : 0,
        cooldown: base * (1 - this.run.stats.value.cdr),
      };
    });
  }

  get recovery() {
    if (!this.cast) return false;
    const [wind, active] = skills[this.cast.id].timing;
    return this.cast.time >= wind + active;
  }
  get immune() {
    const c = this.cast;
    return (
      c?.id === "dash" && c.time >= skills.dash.timing[0] && c.time < skills.dash.timing[0] + skills.dash.immune
    );
  }
  get movement() {
    const c = this.cast;
    if (!c) return;
    if (c.id !== "dash") return { factor: skills[c.id].move };
    const [wind, active] = skills.dash.timing;
    const part = (t: number) => Math.min(active, Math.max(0, t - wind));
    const speed = (skills.dash.distance * (part(c.time + 1 / 60) - part(c.time)) * 60) / active;
    return { factor: 0, velocity: along({ x: 0, y: 0 }, c.aim, speed) };
  }
  start(input: InputSnapshot, origin: Point) {
    for (const [index, key] of (["skill1", "skill2"] as const).entries()) {
      const slot = this.run.slots[index];
      if (!input.buttons[key].pressed || !slot || slot.remaining > 0) continue;
      const level = slot.level - 1,
        id = slot.id;
      const point = input.actionPoints?.[key];
      this.lastAim = actionFacing(origin, point === undefined ? input.pointerWorld : point, input.aim);
      slot.total = slot.remaining = skills[id].cd[level] * (1 - this.run.stats.value.cdr);
      if (id === "boost") this.run.stats.set("boost", skills.boost.add, {}, skills.boost.seconds[level]);
      else
        this.cast = {
          id,
          level,
          time: 0,
          aim: this.lastAim,
          origin: { ...origin },
          instance: this.damage.next(),
          seen: new Set(),
          fired: false,
        };
      return true;
    }
    return false;
  }
  private strike(c: Cast, t: CombatTarget, origin: Point = c.origin) {
    const hit = this.damage.hit(
      {
        sourceId: c.id,
        instance: c.instance,
        segment: 0,
        kind: "skill",
        multiplier: skills[c.id].power[c.level],
        stats: this.run.stats.value,
      },
      t,
      c.seen,
    );
    if (hit?.applied && !hit.defeated) {
      const { distance, stun } = combatConfig.enemyHit.skill;
      t.knockback?.(origin, c.id === "spin" ? skills.spin.push : distance, stun);
    }
  }
  private sweep(c: Cast, from: Point, to: Point, width: number, targets: readonly CombatTarget[]) {
    const covered = this.areas && new Array<string>();
    if (covered) this.areas?.push({ id: "dash", from, to: { ...to }, radius: width / 2, covered });
    const dx = to.x - from.x,
      dy = to.y - from.y;
    for (const t of targets) {
      const v = ((t.position.x - from.x) * dx + (t.position.y - from.y) * dy) / (dx * dx + dy * dy || 1);
      const p = along(from, { x: dx, y: dy }, Math.min(1, Math.max(0, v)));
      if (distance(t.position, p) > width / 2 || this.blocked(t.position)) continue;
      covered?.push(t.id);
      this.strike(c, t);
    }
  }
  advance(dt: number, origin: Point, targets: readonly CombatTarget[]) {
    if (this.areas) this.areas.length = 0;
    this.run.stats.advance(dt);
    for (const slot of this.run.slots)
      if (slot) slot.remaining = slot.remaining - dt < 1e-9 ? 0 : slot.remaining - dt;
    const c = this.cast;
    if (c) {
      const [wind, active, tail] = skills[c.id].timing;
      const previous = c.time;
      c.justFired = false;
      c.time += dt;
      if (c.time >= wind && previous < wind + active) {
        if (c.id === "dash") {
          this.sweep(c, c.origin, origin, skills.dash.width, targets);
          c.origin = { ...origin };
        } else if (c.id === "spin") {
          const radius = skills.spin.radius[c.level];
          const covered = this.areas && new Array<string>();
          if (covered) this.areas?.push({ id: "spin", center: { ...origin }, radius, covered });
          for (const t of targets) {
            if (distance(origin, t.position) > radius) continue;
            covered?.push(t.id);
            this.strike(c, t, origin);
          }
        } else if (c.id === "wave" && !c.fired) {
          // 从物理中心扫到剑尖的地面投影，首段也要检查墙和贴身目标。
          const launch = this.waveLaunch(c.aim);
          this.bolts.push({ cast: c, origin: { ...origin }, position: { ...origin }, distance: 0, launch });
          c.justFired = true;
          c.fired = true;
        }
      }
      if (c.time >= wind + active + tail) this.cast = undefined;
    }
    this.bolts = this.bolts.filter((b) => {
      const max = skills.wave.reach[b.cast.level];
      const end = Math.min(max, b.distance === 0 ? b.launch : b.distance + dt * skills.wave.speed);
      const from = b.distance;
      let stopped = false;
      while (b.distance < end) {
        const next = Math.min(b.distance + 4, end);
        const point = along(b.origin, b.cast.aim, next);
        if (this.blocked(point)) {
          stopped = true;
          break;
        }
        b.distance = next;
        b.position = point;
      }
      const covered = this.areas && new Array<string>();
      if (covered && b.distance > from) this.areas?.push({
        id: "wave", origin: b.origin, aim: b.cast.aim, launch: b.launch, from, to: b.distance, covered,
      });
      for (const target of targets) {
        if (crossesCrescent(b.origin, b.cast.aim, target.position, b.launch, from, b.distance)
          && !this.blocked(target.position)) {
          covered?.push(target.id);
          this.strike(b.cast, target, b.origin);
        }
      }
      return !stopped && b.distance < max;
    });
  }
}
