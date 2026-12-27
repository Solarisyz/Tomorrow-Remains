import { combatConfig } from "../config/combat";
import type { InputSnapshot, Point } from "../core/contracts";

const epsilon = 1e-9;

// 速度线性衰减，以每个实际物理步的中点积分，保留完整闪避的距离。
export function dodgeFactor(elapsed: number, step: number) {
  const { dodgeDuration, dodgeSpeedMultiplier, dodgeEase } = combatConfig;
  const duration = Math.min(step, Math.max(0, dodgeDuration - elapsed));
  return dodgeSpeedMultiplier * duration / step * (1 + dodgeEase * (1 - (2 * elapsed + duration) / dodgeDuration));
}

export class Dodge {
  direction?: Point;
  elapsed = 0;
  private perfectAt?: number;

  get perfectProgress() {
    if (!this.direction || this.perfectAt === undefined) return;
    return (this.elapsed - this.perfectAt) / (combatConfig.dodgeDuration - this.perfectAt);
  }

  // 只有敌方攻击实际接触时才检查。同一次闪避中的其余攻击只享受免伤。
  tryPerfect() {
    if (!this.direction || this.perfectAt !== undefined ||
        this.elapsed + epsilon >= combatConfig.perfectDodge.window) return false;
    this.perfectAt = this.elapsed;
    return true;
  }

  get isInvulnerable() {
    return !!this.direction && (this.perfectAt !== undefined || this.elapsed + epsilon < combatConfig.invulnerableTime);
  }

  get progress() {
    return this.direction ? this.elapsed / combatConfig.dodgeDuration : undefined;
  }

  start({ aim, move }: Pick<InputSnapshot, "aim" | "move">): void {
    this.perfectAt = undefined;
    this.direction = move.x || move.y ? move : { x: -aim.x, y: -aim.y };
    this.elapsed = 0;
  }

  advance(seconds: number): void {
    this.elapsed += seconds;
    if (this.elapsed + epsilon >= combatConfig.dodgeDuration) {
      this.direction = undefined;
      this.elapsed = 0;
    }
  }
}
