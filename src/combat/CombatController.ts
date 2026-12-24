import { initialFacing } from "../core/inputState";
import { combatConfig } from "../config/combat";
import type { InputSnapshot, Point } from "../core/contracts";
import { longswordAttacks } from "../weapons/longswordAttacks";
import { Dodge } from "./Dodge";
import { resolveAttack } from "./AttackResolver";
import type { AttackData, CombatTarget } from "./CombatTypes";

const epsilon = 1e-9;

export class CombatController {
  comboIndex = 0;
  private attackElapsed = 0;
  private readonly dodge = new Dodge();
  facing: Point = initialFacing;
  get dodgeDirection() { return this.dodge.direction; }
  get elapsed() { return this.dodgeDirection ? this.dodge.elapsed : this.attackElapsed; }
  private expires = 0;
  private readonly hit = new Set<string>();

  constructor(private readonly attacks: readonly AttackData[] = longswordAttacks) {}

  get attack(): AttackData | undefined { return this.attacks[this.comboIndex - 1]; }
  get state() { return this.dodgeDirection ? "dodging" : this.attack ? "attacking" : "idle"; }
  get bufferRemaining() { return Math.max(0, this.expires - this.elapsed); }

  get rangeAttack(): AttackData | undefined {
    return this.dodgeDirection ? undefined : this.attack ?? this.attacks[0];
  }

  get attackPhase() {
    const attack = this.attack;
    if (!attack) return this.dodgeDirection ? "dodge" : "preview";
    if (this.elapsed + epsilon < attack.activeStart) return "startup";
    return this.elapsed + epsilon < attack.activeEnd ? "active" : "recovery";
  }

  get isInvulnerable() {
    return this.dodge.isInvulnerable;
  }

  get canCancel() {
    const window = this.attack?.cancel;
    return !!window && this.elapsed + epsilon >= window[0] && this.elapsed <= window[1] + epsilon;
  }

  update(dt: number, input: InputSnapshot, origin: Point, targets: readonly CombatTarget[]): void {
    if (this.dodgeDirection) {
      this.dodge.advance(dt);
      if (!this.dodgeDirection) this.changeAttack(0, input.aim);
      return;
    }

    const attack = this.attack;
    const pressed = input.buttons.attack.pressed;
    if (!attack) {
      this.facing = input.aim;
      if (input.buttons.dodge.pressed) this.startDodge(input);
      else if (pressed) this.changeAttack(1, input.aim);
      return;
    }

    const previous = this.elapsed;
    this.attackElapsed += dt;
    // 低帧率跨过整个生效区间时补一次判定。
    const crossed = previous < attack.activeStart && this.elapsed >= attack.activeEnd;
    if (crossed || this.attackPhase === "active") {
      resolveAttack(attack, origin, this.facing, targets, this.hit);
    }

    if (input.buttons.dodge.pressed && this.canCancel) {
      this.startDodge(input);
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
        this.changeAttack(this.comboIndex + 1, input.aim);
        return;
      }
      if (pressed && !this.expires && this.elapsed < start) this.expires = this.elapsed + combatConfig.bufferTime;
    }
    if (this.elapsed + epsilon >= attack.totalDuration) this.changeAttack(0, input.aim);
  }

  private startDodge(input: InputSnapshot): void {
    this.changeAttack(0, input.aim);
    this.dodge.start(input);
  }

  private changeAttack(index: number, facing: Point): void {
    this.comboIndex = index;
    this.facing = facing;
    this.attackElapsed = 0;
    this.expires = 0;
    this.hit.clear();
  }
}
