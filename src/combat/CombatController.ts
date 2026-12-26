import { actionFacing, initialFacing } from "../core/inputState";
import { combatConfig } from "../config/combat";
import type { InputSnapshot, Point } from "../core/contracts";
import { longswordAttacks } from "../weapons/longswordAttacks";
import { Dodge } from "./Dodge";
import { RunState } from "../upgrades/RunState";
import { DamageResolver } from "./DamageResolver";
import { SkillController } from "../skills/SkillController";
import { inAttack } from "./AttackResolver";
import type { AttackData, CombatTarget } from "./CombatTypes";

const epsilon = 1e-9;

export class CombatController {
  comboIndex = 0;
  private attackElapsed = 0;
  private readonly dodge = new Dodge();
  private stunRemaining = 0;
  get stunned() { return this.stunRemaining > 0; }

  stagger(aim: Point, force = false) {
    if (!force && (this.isInvulnerable || this.stunned)) return false;
    this.dodge.direction = undefined;
    this.skills.cast = undefined;
    this.changeAttack(0, aim);
    this.gap = Infinity;
    this.nextStage = 1;
    this.stunRemaining = combatConfig.hitStun;
    return true;
  }
  facing: Point = initialFacing;
  get dodgeDirection() { return this.dodge.direction; }
  get elapsed() { return this.dodgeDirection ? this.dodge.elapsed : this.attackElapsed; }
  private expires = 0;
  private bufferedAim?: Point;
  private readonly hit = new Set<string>();

  private instance = 0;
  private speed = 1;
  private gap = Infinity;
  readonly skills: SkillController;
  constructor(private readonly attacks: readonly AttackData[] = longswordAttacks,
    readonly run = new RunState(), readonly damage = new DamageResolver(),
    private readonly continuous = false) {
    this.skills = new SkillController(run, damage);
  }

  get attack(): AttackData | undefined { return this.attacks[this.comboIndex - 1]; }
  get state() { return this.stunned ? "stunned" : this.dodgeDirection ? "dodging" : this.skills.cast ? "skill" : this.attack ? "attacking" : "idle"; }
  get bufferRemaining() { return Math.max(0, this.expires - this.elapsed) / this.speed; }

  get rangeAttack(): AttackData | undefined {
    return this.stunned || this.dodgeDirection || this.skills.cast ? undefined : this.attack ?? this.attacks[0];
  }

  get attackPhase() {
    const attack = this.attack;
    if (!attack) return this.dodgeDirection ? "dodge" : "preview";
    if (this.elapsed + epsilon < attack.activeStart) return "startup";
    return this.elapsed + epsilon < attack.activeEnd ? "active" : "recovery";
  }

  get isInvulnerable() {
    return this.dodge.isInvulnerable || this.skills.immune;
  }

  get canCancel() {
    const window = this.attack?.cancel;
    return !!window && this.elapsed + epsilon >= window[0] && this.elapsed <= window[1] + epsilon;
  }

  update(dt: number, input: InputSnapshot, origin: Point, targets: readonly CombatTarget[]): void {
    const attackAim = () => {
      const point = input.actionPoints?.attack;
      return actionFacing(origin, point === undefined ? input.pointerWorld : point, input.aim);
    };
    // 硬直期间已发出的剑气、增益和冷却仍按场景时间推进。
    this.skills.advance(dt, origin, targets);
    if (this.stunned) {
      this.stunRemaining -= dt;
      if (this.stunRemaining > epsilon) return;
      this.stunRemaining = 0;
    }
    if (this.skills.cast) {
      if (this.skills.recovery && input.buttons.dodge.pressed) {
        this.skills.cast = undefined;
        this.startDodge(input);
      } else if (this.skills.recovery && input.buttons.attack.pressed) {
        this.skills.cast = undefined;
        this.changeAttack(1, attackAim());
      }
      return;
    }
    if (this.dodgeDirection) {
      this.dodge.advance(dt);
      if (!this.dodgeDirection) this.changeAttack(0, input.aim);
      return;
    }

    const attack = this.attack;
    const pressed = input.buttons.attack.pressed || (this.continuous && input.buttons.attack.held);
    const skill = () => {
      if (!this.skills.start(input,origin)) return false;
      this.changeAttack(0, this.skills.lastAim);
      this.gap = Infinity;
      return true;
    };
    if (!attack) {
      this.facing = input.aim;
      if (input.buttons.dodge.pressed) this.startDodge(input);
      else if (!skill() && pressed) this.changeAttack(this.gap <= 0 ? this.nextStage : 1, attackAim());
      else this.gap += dt;
      return;
    }

    const previous = this.elapsed;
    this.attackElapsed += dt * this.speed;
    // 低帧率跨过整个生效区间时补一次判定。
    const crossed = previous < attack.activeStart && this.elapsed >= attack.activeEnd;
    if (crossed || this.attackPhase === "active") {
      for (const t of targets) {
        if (!inAttack(origin,this.facing,t.position,attack)) continue;
        const result = this.damage.hit({sourceId:attack.id, instance:this.instance, segment:this.comboIndex,
          kind:"normal", multiplier:attack.damageMultiplier, stats:this.run.stats.value},t,this.hit);
        if (result?.applied && !result.defeated) {
          const { thrustDistance, finisherStun } = combatConfig.enemyHit;
          if (this.comboIndex === 1) t.knockback?.(origin, thrustDistance, 0);
          if (this.comboIndex === 3) t.knockback?.(origin, 0, finisherStun);
        }
      }
    }

    if (input.buttons.dodge.pressed && this.canCancel) {
      this.startDodge(input);
      return;
    }

    if (this.canCancel && skill()) return;
    if (this.continuous) {
      if (this.elapsed + epsilon >= attack.totalDuration) {
        this.nextStage = this.comboIndex % this.attacks.length + 1;
        this.gap = -(attack.totalDuration - attack.activeEnd) / this.speed;
        this.changeAttack(pressed ? this.nextStage : 0, pressed ? attackAim() : input.aim);
      }
      return;
    }

    // 已缓存的请求按窗口首次交叠时间判定，新按键不能追溯到上一帧。
    const window = attack.combo;
    if (window) {
      const [start, end] = window;
      const overlap = Math.max(previous, start);
      const queued = this.expires > overlap + epsilon && overlap <= end && this.elapsed + epsilon >= start;
      if (this.bufferRemaining <= epsilon) this.expires = 0;
      if (queued || (pressed && this.elapsed + epsilon >= start && this.elapsed <= end + epsilon)) {
        this.changeAttack(this.comboIndex + 1, queued ? this.bufferedAim ?? input.aim : attackAim());
        return;
      }
      if (pressed && !this.expires && this.elapsed < start) {
        this.expires = this.elapsed + combatConfig.bufferTime * this.speed;
        this.bufferedAim = input.actionPoints?.attack === null ? undefined : attackAim();
      }
    }
    if (this.elapsed + epsilon >= attack.totalDuration) this.changeAttack(0, input.aim);
  }

  private nextStage = 1;
  private startDodge(input: InputSnapshot): void {
    this.changeAttack(0, input.aim);
    this.gap = Infinity;
    this.dodge.start(input);
  }

  private changeAttack(index: number, facing: Point): void {
    this.speed = index ? this.run.stats.value.haste : 1;
    if (index) this.instance = this.damage.next();
    this.comboIndex = index;
    this.facing = facing;
    this.attackElapsed = 0;
    this.expires = 0;
    this.bufferedAim = undefined;
    this.hit.clear();
  }
}
