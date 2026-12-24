import { combatConfig } from "../config/combat";
import type { InputSnapshot, Point } from "../core/contracts";

const epsilon = 1e-9;

export class Dodge {
  direction?: Point;
  elapsed = 0;

  get isInvulnerable() {
    return !!this.direction && this.elapsed + epsilon < combatConfig.invulnerableTime;
  }

  get progress() {
    return this.direction ? this.elapsed / combatConfig.dodgeDuration : undefined;
  }

  start({ aim, move }: InputSnapshot): void {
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
