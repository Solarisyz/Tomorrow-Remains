import { ResonanceEffects, recharge } from "../combat/ResonanceEffects";
import { tuning } from "../config/resonance";
import { SkillZones, along, distance, type SkillArea } from "./SkillZones";
import { initialFacing } from "../core/inputState";
import { crossesCrescent } from "./CrescentShape";
import { waveLaunchDistance } from "../player/SkillPose";
import { skills, type Skill, type Mutation } from "../config/build";
import type { Point } from "../core/contracts";
import type { CombatTarget } from "../combat/CombatTypes";
import type { DamageResolver } from "../combat/DamageResolver";
import type { RunState } from "../upgrades/RunState";

export type { SkillArea } from "./SkillZones";

interface Cast {
  id: Skill;
  level: number;
  mutation?: Mutation;
  center?: Point;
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
  starlight: boolean;
  origin: Point;
  distance: number;
  launch: number;
  position: Point;
}
export const spinRadius = (c: Cast) => c.mutation === "b" ? skills.spin.wide : skills.spin.radius[c.level];

export class SkillController {
  cast?: Cast;
  lastAim = initialFacing;
  readonly zones: SkillZones;
  readonly resonance: ResonanceEffects;
  // 仅训练营订阅。覆盖名单在去重与伤害结算前记录，保留投射物消失的最后一帧。
  get damageAreas(): readonly SkillArea[] { return this.zones.areas ?? []; }
  enableRangeDebug() { this.zones.areas = []; }
  bolts: Bolt[] = [];
  set blocked(check: (point: Point) => boolean) { this.zones.blocked = check; }
  get blocked() { return this.zones.blocked; }
  waveLaunch: (aim: Point) => number = waveLaunchDistance;
  constructor(
    readonly run: RunState,
    private readonly damage: DamageResolver,
  ) {
    this.zones = new SkillZones(run, damage);
    this.resonance = new ResonanceEffects(run, this.zones);
  }
  get snapshot() {
    return this.run.slots.map((slot) => {
      if (!slot) return;
      const { id, level, total, remaining } = slot;
      const charges = id === "dash" && slot.mutation === "a" ? slot.charges ?? 2 : undefined;
      const base = skills[id].cd[level - 1];
      return {
        id, mutation: slot.mutation, charges,
        level,
        total,
        remaining,
        base,
        progress: total ? remaining / total : 0,
        cooldown: this.run.cooldown(id, level),
      };
    });
  }

  get recovery() {
    if (!this.cast) return false;
    const [wind, active] = skills[this.cast.id].timing;
    return this.cast.time >= wind + active;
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
  private healClock = 0;
  private echoes: { cast: Cast; from: Point; to: Point; delay: number }[] = [];
  readonly trails: { from: Point; to: Point; age: number }[] = [];
  get needsTargets() {
    return !!(this.cast || this.zones.field || this.bolts.length || this.zones.pending.length || this.echoes.length);
  }

  private slot(id: Skill) { return this.run.slots.find(s => s?.id === id); }

  resetTraining() {
    this.cast = undefined;
    this.run.resetEncounter();
    this.resonance.reset();
    this.zones.pending.length = this.zones.flashes.length = 0;
    this.zones.field = undefined;
    this.zones.paralyzed.clear();
    this.bolts.length = this.echoes.length = this.trails.length = 0;
    this.healClock = 0;
    if (this.zones.areas) this.zones.areas.length = 0;
  }

  canUse(index: number) {
    const slot = this.run.slots[index];
    return !!slot && (slot.id === "dash" && slot.mutation === "a" ? slot.charges !== 0 : !slot.remaining);
  }

  start(index: number, origin: Point, aim: Point) {
    const slot = this.run.slots[index];
    if (!slot || !this.canUse(index)) return false;
    const { id, mutation } = slot;
    const level = slot.level - 1;
    const double = id === "dash" && mutation === "a";
    if (double) slot.charges = (slot.charges ?? 2) - 1;
    if (!slot.remaining) slot.total = slot.remaining = this.run.cooldown(id, slot.level);
    this.lastAim = aim;
    this.resonance.charge();
    if (id === "boost") {
      this.run.stats.set("boost", skills.boost.add, {}, skills.boost.seconds[level] +
        (mutation === "a" ? skills.boost.extend : 0));
    } else {
      const center = id === "gravity" || id === "thunder"
        ? this.zones.project(origin, this.lastAim, skills[id].range) : undefined;
      this.cast = {
        id, mutation, level, time: 0, aim: this.lastAim, origin: { ...origin }, center,
        instance: this.damage.next(), seen: new Set(), fired: false,
      };
    }
    return true;
  }

  private heal(fraction: number) {
    const max = this.run.hp.state.max;
    this.run.hp.resize(max, Math.max(1, Math.round(max * fraction)));
  }

  tryCounter() {
    const c = this.cast;
    if (c?.id !== "counter" || this.recovery || c.fired) return false;
    c.fired = true;
    c.time = skills.counter.timing[1];
    this.zones.pending.push({ id: "counter", center: c.origin, radius: skills.counter.radius,
      power: skills.counter.power[c.level], delay: 0 });
    const slot = this.slot("counter");
    if (c.mutation === "a" && slot) slot.remaining = 0;
    if (c.mutation === "b") this.heal(skills.counter.heal);
    return true;
  }

  shieldBroken(origin: Point) {
    if (this.run.shieldRemaining <= 0) return;
    this.run.shieldRemaining = 0;
    if (this.slot("shield")?.mutation === "a") {
      this.zones.pending.push({ id: "shield", center: { ...origin }, radius: skills.shield.radius,
        power: skills.shield.burst, delay: 0 });
    }
  }

  normalSwing(origin: Point, aim: Point, charged: boolean) {
    if (charged && this.run.ranks.star >= 3) {
      this.launch({ id: "wave", level: 0, origin: { ...origin }, aim, seen: new Set(),
        instance: this.damage.next(), fired: true, time: 0 }, origin, true);
    }
    if (!this.run.stats.remaining("boost") || this.slot("boost")?.mutation !== "b") return;
    this.launch({ id: "boost", level: 2, origin: { ...origin }, aim, seen: new Set(),
      instance: this.damage.next(), fired: true, time: 0 }, origin);
  }

  private launch(cast: Cast, origin: Point, starlight = false) {
    this.bolts.push({ cast, starlight, origin: { ...origin }, position: { ...origin }, distance: 0, launch: this.waveLaunch(cast.aim) });
  }

  private fire(c: Cast, origin: Point) {
    const { id, mutation, level } = c;
    c.fired = c.justFired = true;
    if (id === "wave") {
      this.launch(c, origin);
      if (mutation === "a") {
        const angle = Math.atan2(c.aim.y, c.aim.x);
        for (const side of [-1, 1]) {
          const a = angle + side * skills.wave.spread;
          this.launch({ ...c, aim: { x: Math.cos(a), y: Math.sin(a) },
            seen: new Set(), instance: this.damage.next() }, origin);
        }
      }
    } else if (id === "shield") {
      this.healClock = 0;
      this.run.shieldRemaining = skills.shield.seconds[level];
      this.run.shield = Math.max(this.run.shield, Math.round(this.run.hp.state.max * skills.shield.fraction[level]));
    } else if (id === "gravity" || id === "thunder") {
      const area = { id, center: c.center!, radius: skills[id].radius[level] };
      const chain = id === "thunder" && mutation === "a" ? new Map<string, number>() : undefined;
      this.zones.pending.push({ ...area, chain, pull: id === "gravity", delay: 0, power: skills[id].power[level], core: id === "thunder" && mutation === "b" });
      if (mutation === "a") {
        const count = skills[id].ticks;
        const power = id === "gravity" ? skills.gravity.pulse : skills.thunder.extra;
        for (let i = 1; i <= count; i++) this.zones.pending.push({ ...area, chain, delay: i * skills[id].interval, power });
      }
    }
  }

  private sweep(c: Cast, from: Point, to: Point, width: number, targets: readonly CombatTarget[], echo = false) {
    const covered = this.zones.areas && new Array<string>();
    if (covered) this.zones.areas?.push({ id: "dash", from, to: { ...to }, radius: width / 2, covered });
    const dx = to.x - from.x,
      dy = to.y - from.y;
    for (const t of targets) {
      const v = ((t.position.x - from.x) * dx + (t.position.y - from.y) * dy) / (dx * dx + dy * dy || 1);
      const p = along(from, { x: dx, y: dy }, Math.min(1, Math.max(0, v)));
      if (distance(t.position, p) > width / 2 || this.blocked(t.position)) continue;
      covered?.push(t.id);
      this.zones.strike("dash", c.instance, c.seen, t, echo ? skills.dash.echoPower : skills.dash.power[c.level], echo ? 1 : 0);
    }
  }
  advance(dt: number, origin: Point, targets: readonly CombatTarget[]) {
    const zones = this.zones;
    zones.advance(dt);
    this.run.stats.advance(dt);
    this.resonance.advance(dt);
    for (const slot of this.run.slots) if (slot) recharge(slot, dt);
    this.advanceShield(dt);
    for (const trail of this.trails) trail.age += dt;
    while (this.trails.length && this.trails[0].age > 0.14) this.trails.shift();
    this.echoes = this.echoes.filter(e => {
      if ((e.delay -= dt) > 1e-9) return true;
      this.sweep(e.cast, e.from, e.to, skills.dash.width, targets, true);
      this.trails.push({ from: e.from, to: e.to, age: 0 });
      return false;
    });
    const c = this.cast;
    if (c) {
      const [wind, active, tail] = skills[c.id].timing;
      const previous = c.time;
      c.justFired = false;
      c.time += dt;
      if (c.time + 1e-9 >= wind && previous < wind + active) {
        if (c.id === "dash") {
          this.sweep(c, c.origin, origin, skills.dash.width, targets);
          if (c.mutation === "b") this.echoes.push({ cast: c, from: c.origin, to: { ...origin }, delay: skills.dash.echoDelay });
          c.origin = { ...origin };
        } else if (c.id === "spin") {
          const radius = spinRadius(c);
          const ring = (segment: number, power: number) => zones.circle({ id: "spin", center: origin, radius }, targets,
            t => {
              const hit = zones.strike("spin", c.instance, c.seen, t, power, segment);
              if (c.mutation === "b" && hit?.applied && !hit.defeated) {
                t.knockback?.(origin, skills.spin.push, skills.spin.stun);
              }
            });
          const mid = wind + active / 2;
          if (c.mutation !== "a" || previous < mid) ring(0, skills.spin.power[c.level]);
          if (c.mutation === "a" && c.time >= mid) ring(1, skills.spin.secondPower);
        } else if (c.id !== "counter" && !c.fired) {
          this.fire(c, origin);
          if (c.id === "shield") this.advanceShield(Math.max(0, c.time - wind));
        }
      }
      if (c.time + 1e-9 >= wind + active + tail) this.cast = undefined;
    }
    this.advanceBolts(dt, targets);
    zones.resolve(targets);
    if (c?.id === "gravity" && c.justFired && c.mutation === "b") {
      zones.field = { id: c.id, center: c.center!, radius: skills.gravity.radius[c.level], remaining: skills.gravity.duration };
    }
  }

  private advanceShield(dt: number) {
    if (this.run.shieldRemaining <= 0) return;
    const active = Math.min(dt, this.run.shieldRemaining);
    if (this.run.shield > 0 && this.slot("shield")?.mutation === "b") {
      this.healClock += active;
      while (this.healClock + 1e-9 >= skills.shield.interval) {
        this.heal(skills.shield.heal);
        this.healClock -= skills.shield.interval;
      }
    }
    this.run.shieldRemaining -= active;
    // 自然到期直接撤盾，只有受到攻击时才走破盾结算。
    if (!this.run.shield || this.run.shieldRemaining < 1e-9) this.run.shield = this.run.shieldRemaining = 0;
  }

  private advanceBolts(dt: number, targets: readonly CombatTarget[]) {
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
      const covered = this.zones.areas && new Array<string>();
      if (covered && b.distance > from) this.zones.areas?.push({
        id: "wave", variant: b.starlight ? "starlight" : b.cast.id === "boost" ? "boost" : undefined,
        origin: b.origin, aim: b.cast.aim, launch: b.launch, from, to: b.distance, covered,
      });
      for (const target of targets) {
        if (crossesCrescent(b.origin, b.cast.aim, target.position, b.launch, from, b.distance)
          && !this.blocked(target.position)) {
          covered?.push(target.id);
          const { id, instance, seen, level, mutation } = b.cast;
          const power = b.starlight ? tuning.starlight.wave : id === "boost" ? skills.boost.bladePower : skills.wave.power[level];
          const center = { ...target.position };
          const hit = this.zones.strike(b.starlight ? "starlight" : id, instance, seen, target, power);
          if (hit?.applied && mutation === "b") this.zones.pending.push({
            id: "explosion", center, radius: skills.wave.explosionRadius, power: skills.wave.explosionPower, delay: 0,
          });
        }
      }
      return !stopped && b.distance < max;
    });
  }
}
