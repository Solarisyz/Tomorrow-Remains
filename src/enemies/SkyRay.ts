import { skyRay as cfg, roof } from "../config/skyRay";
import { Health } from "../core/Health";
import type { DamageRequest, Point } from "../core/contracts";
import type { CombatTarget } from "../combat/CombatTypes";
import { along, angleTo, constrain, closestOnSegment, crosses, distance, polar, trackEnd, safeInWave } from "../levels/Rooftop";

const { wing, rush, fan, pillar, tide } = cfg;
type Action = "ready" | "swim" | "turn" | "settle" | "lift" | "wingWarn" | "sweep" | "brace" | "rush" | "fold" | "open"
  | "return" | "pillar" | "warn" | "shock" | "rest" | "dead";
type Skill = "rush" | "fan";
type Attack = "wing" | "secondWing" | "rush" | "followRush" | "fan";
type Harm = (amount: number, source: string, origin: Point) => void;
type Feather = { point: Point; angle: number; volley: { spent: boolean } };
type RushTrail = { origin: Point; head: Point; heading: number; startedAt: number };

export class SkyRay implements CombatTarget {
  readonly id = "sky-ray";
  private readonly hp = new Health(cfg.hp);
  get health() { return this.hp.state; }
  position: Point = roof.ray;
  heading = Math.PI / 2;
  action: Action = "ready";
  phase: 0 | 1 = 0;
  elapsed = 0;
  duration: number = cfg.grace;
  time = 0;
  side = 1;
  wave = 0;
  endpoint: Point = this.position;
  feathers: Feather[] = [];
  private trails: RushTrail[] = [];
  private second = false;
  private spent = false;
  private lastSkill?: Skill;
  private skillStreak = 0;
  private turning: { attack: Attack; from: number; delta: number } = { attack: "wing", from: 0, delta: 0 };
  private rushFollowup = false;

  constructor(private readonly random = Math.random) {}

  get progress() { return Math.min(1, this.elapsed / this.duration); }
  get immune() { return this.action === "pillar"; }
  get gold() {
    if (this.action === "return") return 0;
    return this.immune ? this.progress : this.phase;
  }
  get sweepCenter() { return this.heading + this.side * wing.offset; }
  get rays() {
    const n = fan.count[this.phase];
    return Array.from({ length: n }, (_, i) => this.heading + fan.arc[this.phase] * (i / (n - 1) - 0.5));
  }

  get burningTrails() {
    return this.trails.flatMap(({ origin, head, heading, startedAt }) => {
      const age = this.time - startedAt;
      const end = distance(origin, head);
      // 路径上每一点从 Boss 经过的时刻开始计时，先点燃的部分先熄灭。
      const start = Math.max(0, (age - rush.fire.lifetime) * rush.speed[1]);
      if (end <= start) return [];
      return [{ origin, head, heading, age, start, end, tail: along(origin, heading, start) }];
    });
  }

  // 长剑与各技能以点作判定。躯干采样共享目标 ID，沿用每段/每颗剑气的命中去重。
  targets(): CombatTarget[] {
    if (this.immune || !this.health.current) return [];
    const points: CombatTarget[] = [this];
    for (let i = 0; i < 12; i++) {
      points.push({ id: this.id, position: along(this.position, i * Math.PI / 6, cfg.body),
        health: this.health, takeDamage: request => this.takeDamage(request) });
    }
    return points;
  }

  takeDamage(request: DamageRequest) {
    const result = this.hp.takeDamage(this.immune ? { amount: 0 } : request);
    if (result.defeated) {
      this.feathers = [];
      this.trails = [];
      this.start("dead", Infinity);
    } else if (!this.phase && this.health.current <= cfg.hp * cfg.threshold) {
      this.phase = 1;
      this.recordAttack();
      this.feathers = [];
      this.heading = angleTo(this.position, roof.center);
      this.start("return", pillar.delay);
    }
    return result;
  }

  private start(action: Action, seconds: number) {
    this.action = action;
    this.duration = seconds;
    this.elapsed = 0;
    this.spent = false;
  }

  private choose(player: Point) {
    if (distance(this.position, player) <= cfg.near) {
      if (this.random() < cfg.sweepChance) this.prepareAttack("wing", player);
      else this.startSwim(player);
      return;
    }

    const useRush = this.canUse("rush") && (!this.canUse("fan") || this.random() < rush.farChance);
    this.prepareAttack(useRush ? "rush" : "fan", player);
  }

  private canUse(skill: Skill) {
    return this.lastSkill !== skill || this.skillStreak < cfg.skillRepeatLimit;
  }

  private recordAttack(skill?: Skill) {
    this.skillStreak = !skill ? 0 : this.lastSkill === skill ? this.skillStreak + 1 : 1;
    this.lastSkill = skill;
  }

  private startSwim(player: Point) {
    this.heading = angleTo(this.position, player);
    this.start("swim", cfg.step);
  }

  private turnIfBehind(attack: Attack, player: Point) {
    const dx = player.x - this.position.x;
    const dy = player.y - this.position.y;
    const forward = dx * Math.cos(this.heading) + dy * Math.sin(this.heading);
    if (forward >= -1e-6) return false;
    const angle = angleTo(this.position, player) - this.heading;
    this.turning = { attack, from: this.heading, delta: Math.atan2(Math.sin(angle), Math.cos(angle)) };
    this.start("turn", cfg.turn.duration);
    return true;
  }

  private prepareAttack(attack: Attack, player: Point) {
    if (this.turnIfBehind(attack, player)) return;
    const angle = angleTo(this.position, player);
    if (attack === "wing") {
      // 面向画面下方时，正角对应画面左翼。先选翼再锁定扇区。
      const lateral = Math.sin(angle - this.heading);
      this.side = Math.abs(lateral) < 1e-6 ? (this.random() < 0.5 ? 1 : -1) : Math.sign(lateral);
      this.heading = angle - this.side * 0.26;
      this.second = false;
      this.start("lift", wing.lift);
      return;
    }
    if (attack === "secondWing") {
      this.start("lift", wing.secondLift);
      return;
    }
    if (attack !== "fan") {
      const endpoint = trackEnd(this.position, angle);
      if (distance(this.position, endpoint) >= rush.radius * 2) {
        this.heading = angle;
        this.endpoint = endpoint;
        this.rushFollowup = attack === "followRush";
        this.start("brace", rush.windup);
        return;
      }
      if (attack === "followRush") {
        this.start("rest", wing.recovery);
        return;
      }
      // 靠边时可能没有足够的掠击距离。
      if (!this.canUse("fan")) {
        this.startSwim(player);
        return;
      }
    }
    this.heading = angle;
    this.start("fold", fan.windup);
  }

  private moveTo(point: Point, step: number) {
    this.position = distance(this.position, point) <= step
      ? point : along(this.position, angleTo(this.position, point), step);
  }

  update(dt: number, player: Point, hurt: Harm) {
    if (this.action === "dead") return;
    this.elapsed += dt;
    this.time += dt;
    const done = this.elapsed >= this.duration;
    this.feathers = this.feathers.filter(f => {
      const from = f.point;
      f.point = along(from, f.angle, fan.speed * dt);
      if (!f.volley.spent && crosses(from, f.point, player, fan.radius)) {
        f.volley.spent = true;
        hurt(fan.damage, "ray-feather", from);
        return false;
      }
      return polar(f.point).r <= roof.edge + fan.radius;
    });

    switch (this.action) {
      case "ready":
      case "rest":
        if (done) this.choose(player);
        break;
      case "swim":
        this.position = constrain(along(this.position, this.heading, cfg.swim * dt), 0, roof.bossEdge);
        if (done) this.choose(player);
        break;
      case "turn": {
        const { from, delta } = this.turning;
        const t = this.progress;
        this.heading = from + delta * t * t * (3 - 2 * t);
        if (done) this.start("settle", cfg.turn.settle);
        break;
      }
      case "settle":
        if (done) this.prepareAttack(this.turning.attack, player);
        break;
      case "lift":
        if (done) this.start("wingWarn", this.second ? wing.secondWarning : wing.warning);
        break;
      case "wingWarn":
        if (done && !this.turnIfBehind(this.second ? "secondWing" : "wing", player)) {
          this.recordAttack();
          this.start("sweep", wing.active);
        }
        break;
      case "sweep": {
        const diff = angleTo(this.position, player) - this.sweepCenter;
        if (!this.spent && distance(this.position, player) <= wing.radius[this.phase]
          && Math.cos(diff) >= Math.cos(wing.arc[this.phase] / 2)) {
          this.spent = true;
          hurt(wing.damage, "ray-wing", this.position);
        }
        if (!done) break;
        if (!this.second && this.random() < wing.doubleChance) {
          this.side *= -1;
          this.second = true;
          this.prepareAttack("secondWing", player);
        } else if (this.second && this.canUse("rush") && this.random() < rush.followChance) {
          this.prepareAttack("followRush", player);
        } else {
          this.start("rest", wing.recovery);
        }
        break;
      }
      case "brace":
        if (done && !this.turnIfBehind(this.rushFollowup ? "followRush" : "rush", player)) {
          this.recordAttack("rush");
          if (this.phase === 1) {
            this.trails.push({ origin: this.position, head: this.position, heading: this.heading, startedAt: this.time });
          }
          this.start("rush", distance(this.position, this.endpoint) / rush.speed[this.phase]);
        }
        break;
      case "rush": {
        const from = this.position;
        this.moveTo(this.endpoint, rush.speed[this.phase] * dt);
        const trail = this.trails.at(-1);
        if (trail) trail.head = this.position;
        if (!this.spent && crosses(from, this.position, player, rush.radius)) {
          this.spent = true;
          hurt(rush.damage, "ray-rush", from);
        }
        if (done) this.start("rest", rush.recovery);
        break;
      }
      case "fold":
        if (done && !this.turnIfBehind("fan", player)) this.start("open", fan.open);
        break;
      case "open":
        if (done && !this.turnIfBehind("fan", player)) {
          this.recordAttack("fan");
          const volley = { spent: false };
          for (const angle of this.rays) this.feathers.push({ point: this.position, angle, volley });
          this.start("rest", fan.recovery);
        }
        break;
      case "return":
        this.moveTo(roof.center, pillar.speed * dt);
        if (this.position === roof.center) this.heading = Math.PI / 2;
        if (done) this.start("pillar", pillar.duration);
        break;
      case "pillar":
        if (done) this.start("warn", tide.waves[0].warning);
        break;
      case "warn":
        if (done) {
          this.start("shock", tide.flash);
          if (!safeInWave(player, this.wave)) hurt(tide.damage, "ray-tide", roof.center);
        }
        break;
      case "shock":
        if (done) {
          if (this.wave + 1 < tide.waves.length) this.start("warn", tide.waves[++this.wave].warning);
          else this.start("rest", tide.recovery);
        }
        break;
    }
    this.applyBurns(player, hurt);
  }

  private applyBurns(player: Point, hurt: Harm) {
    if (!this.trails.length) return;
    this.trails = this.trails.filter(({ origin, head, startedAt }) =>
      this.time - startedAt < rush.fire.lifetime + distance(origin, head) / rush.speed[1]);
    for (const { tail, head } of this.burningTrails) {
      const contact = closestOnSegment(tail, head, player);
      if (distance(contact, player) > rush.fire.radius) continue;
      // 汇入场景的受击保护与闪避判定。重叠火带只提交一次伤害。
      hurt(rush.fire.damage, "ray-burn", contact);
      break;
    }
  }
}
