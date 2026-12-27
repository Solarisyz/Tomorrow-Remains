import { actionFacing, initialFacing } from "../core/inputState";
import { linked, tuning } from "../config/resonance";
import { skills } from "../config/build";
import { combatConfig } from "../config/combat";
import type { InputSnapshot, Point } from "../core/contracts";
import { flashThrust, longswordAttacks } from "../weapons/longswordAttacks";
import { Dodge } from "./Dodge";
import { RunState } from "../upgrades/RunState";
import { DamageResolver } from "./DamageResolver";
import { SkillController } from "../skills/SkillController";
import { inAttack } from "./AttackResolver";
import type { AttackData, CombatTarget } from "./CombatTypes";

const epsilon = 1e-9;
type Intent = { kind: "dodge"; aim: Point; move: Point }
  | { kind: "skill"; aim: Point; slot: number }
  | { kind: "attack"; aim: Point };
type Transition = "idle" | "cancel" | "recovery" | "dodge";

export class CombatController {
  comboIndex = 0;
  flashing = false;
  flashExit?: number;
  charged = false;
  isEnemy = (_id: string) => true;
  get followUp() {
    return this.flashing && linked(this.run.ranks, "rush") ? 3 : this.comboIndex + 1;
  }
  private protection = 0;
  private perfectDuration = 0;
  private pending?: Intent;
  get bufferedAction() { return this.pending?.kind; }
  private attackElapsed = 0;
  private readonly dodge = new Dodge();
  private stunRemaining = 0;
  get stunned() { return this.stunRemaining > 0; }

  // 重开一轮试招时取消正在执行的动作，避免上一轮的追击命中新木桩。
  resetTraining(aim: Point) {
    this.dodge.direction = undefined;
    this.stunRemaining = this.protection = this.perfectDuration = 0;
    this.skills.resetTraining();
    this.changeAttack(0, aim);
    this.gap = Infinity;
    this.nextStage = 1;
  }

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

  get attack(): AttackData | undefined { return this.flashing ? flashThrust : this.attacks[this.comboIndex - 1]; }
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
    return this.dodge.isInvulnerable || this.protection > epsilon;
  }

  get perfectProgress() {
    return this.protection > epsilon ? 1 - this.protection / this.perfectDuration : this.dodge.perfectProgress;
  }

  evadeContact(origin?: Point) {
    if (this.dodge.tryPerfect()) {
      if (origin) this.skills.resonance.perfect(origin);
      this.perfectDuration = combatConfig.dodgeDuration - this.dodge.elapsed;
      return "perfect";
    }
    if (this.protection > epsilon) return "immune";
    if (this.skills.tryCounter()) return "counter";
    return this.isInvulnerable ? "immune" : "exposed";
  }

  receiveDamage(amount: number, sourceId: string, origin: Point) {
    const hit = this.run.receiveDamage(this.damage, amount, sourceId);
    if (hit?.absorbed && !this.run.shield && !hit.defeated) this.skills.shieldBroken(origin);
    return hit;
  }

  get canCancel() {
    const window = this.attack?.cancel;
    return !!window && this.elapsed + epsilon >= window[0] && this.elapsed <= window[1] + epsilon;
  }

  // 每次只保留一个有效指令，闪避优先。普攻接段仍由原有连击窗口处理。
  private transition(input: InputSnapshot, origin: Point, state: Transition, wait: number) {
    if (state !== "dodge" && wait > combatConfig.actionBuffer + epsilon) return false;
    const { aim, move, buttons } = input;
    const facing = (key: "skill1" | "skill2" | "attack") => {
      const point = input.actionPoints?.[key];
      return actionFacing(origin, point === undefined ? input.pointerWorld : point, aim);
    };
    if (buttons.dodge.pressed) {
      if (state !== "dodge") this.pending = { kind: "dodge", aim, move };
    } else if (this.pending?.kind !== "dodge") {
      if (buttons.skill1.pressed && this.skills.canUse(0)) {
        this.pending = { kind: "skill", aim: facing("skill1"), slot: 0 };
      } else if (buttons.skill2.pressed && this.skills.canUse(1)) {
        this.pending = { kind: "skill", aim: facing("skill2"), slot: 1 };
      } else if (state !== "cancel" && !this.pending &&
          (buttons.attack.pressed || (state === "idle" && this.continuous && buttons.attack.held))) {
        this.pending = { kind: "attack", aim: facing("attack") };
      }
    }
    if (wait > epsilon || !this.pending || (state === "cancel" && this.pending.kind === "attack")) return false;
    const command = this.pending;
    this.pending = undefined;
    if (state === "dodge") {
      // 提前拔剑不延长无敌时间，完美闪避保留原本剩下的保护。
      if (this.perfectProgress !== undefined) this.protection = combatConfig.dodgeDuration - this.dodge.elapsed;
      this.dodge.direction = undefined;
    }
    this.skills.cast = undefined;
    if (command.kind === "dodge") this.startDodge(command);
    else if (command.kind === "skill") {
      this.skills.start(command.slot, origin, command.aim);
      this.changeAttack(0, command.aim);
      this.gap = Infinity;
    } else {
      const flash = state === "dodge" && this.attacks[0].id === longswordAttacks[0].id;
      this.changeAttack(state === "idle" && this.gap <= 0 ? this.nextStage : 1, command.aim, flash);
    }
    return true;
  }

  update(dt: number, input: InputSnapshot, origin: Point, targets: readonly CombatTarget[]): void {
    const attackAim = () => {
      const point = input.actionPoints?.attack;
      return actionFacing(origin, point === undefined ? input.pointerWorld : point, input.aim);
    };
    this.protection = Math.max(0, this.protection - dt);
    // 硬直期间已发出的剑气、增益和冷却仍按场景时间推进。
    const cast = this.skills.cast;
    this.skills.advance(dt, origin, targets);
    if (this.stunned) {
      this.stunRemaining = Math.max(0, this.stunRemaining - dt);
      if (this.stunRemaining <= epsilon) this.stunRemaining = 0;
      if (this.stunned) return;
    }
    if (cast) {
      const [wind, active] = skills[cast.id].timing;
      if (this.transition(input, origin, "recovery", wind + active - cast.time) || this.skills.cast) return;
    }
    if (this.dodgeDirection) {
      const elapsed = this.dodge.elapsed + dt;
      this.dodge.advance(dt);
      if (this.transition(input, origin, "dodge", combatConfig.invulnerableTime - elapsed)) return;
      if (!this.dodgeDirection) this.changeAttack(0, input.aim);
      return;
    }

    const attack = this.attack;
    const pressed = input.buttons.attack.pressed || (this.continuous && input.buttons.attack.held);
    if (!attack) {
      this.facing = input.aim;
      if (!this.transition(input, origin, "idle", 0)) this.gap += dt;
      return;
    }

    const previous = this.elapsed;
    this.attackElapsed += dt * this.speed;
    // 低帧率跨过整个生效区间时补一次判定。
    const crossed = previous < attack.activeStart && this.elapsed >= attack.activeEnd;
    if (previous + epsilon < attack.activeStart && this.elapsed + epsilon >= attack.activeStart) {
      this.skills.normalSwing(origin, this.facing, this.charged);
    }
    if (crossed || this.attackPhase === "active") {
      const multiplier = attack.damageMultiplier * (this.charged ? 1 + tuning.starlight.bonus : 1);
      const base = this.run.stats.value;
      const stats = this.comboIndex === 3 && this.run.ranks.blade >= 4 ? { ...base, crit: 1 } : base;
      for (const t of targets) {
        if (!inAttack(origin, this.facing, t.position, attack, t.meleeRadius)) continue;
        // 目标可能在致死一击后销毁，先保存震波落点和敌人身份。
        const at = { x: t.position.x, y: t.position.y };
        const enemy = this.isEnemy(t.id);
        const result = this.damage.hit({
          sourceId: attack.id, instance: this.instance, segment: this.comboIndex, kind: "normal",
          multiplier: multiplier * this.skills.zones.bonus(at), stats,
        }, t, this.hit);
        if (enemy && result?.applied) {
          this.skills.resonance.contact(this.instance, at, this.comboIndex, this.flashing, this.charged);
        }
        if (result?.applied && !result.defeated) {
          const { thrustDistance, finisherStun } = combatConfig.enemyHit;
          if (this.comboIndex === 1) t.knockback?.(origin, thrustDistance, 0);
          if (this.comboIndex === 3) t.knockback?.(origin, 0, finisherStun);
        }
      }
    }

    const left = (attack.totalDuration - this.elapsed) / this.speed;
    if (this.elapsed <= attack.cancel[1] + epsilon || (this.pending && previous <= attack.cancel[1])) {
      if (this.transition(input, origin, "cancel", (attack.cancel[0] - this.elapsed) / this.speed)) return;
    }
    // 下劈最后一小段收势可预约下一轮，但不能跳过收势。
    if (!attack.combo && !this.continuous && this.transition(input, origin, "recovery", left)) return;
    if (this.continuous) {
      if (this.elapsed + epsilon >= attack.totalDuration) {
        this.nextStage = this.followUp > this.attacks.length ? 1 : this.followUp;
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
        this.changeAttack(this.followUp, queued ? this.bufferedAim ?? input.aim : attackAim());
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
  private startDodge(input: Pick<InputSnapshot, "aim" | "move">): void {
    this.changeAttack(0, input.aim);
    this.gap = Infinity;
    this.dodge.start(input);
  }

  private changeAttack(index: number, facing: Point, flash = false): void {
    this.pending = undefined;
    this.flashExit = this.flashing && (index === 2 || index === 3) ? this.attackElapsed : undefined;
    this.flashing = flash;
    this.charged = !!index && this.skills.resonance.consume();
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
