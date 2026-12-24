import Phaser from "phaser";
import { academy } from "../config/academy";
import type { Damageable, InputSnapshot, Point } from "../core/contracts";

const { damage, range, halfAngle, windupMs, activeMs, recoveryMs } = academy.attack;

export class AcademySlash {
  private readonly graphic: Phaser.GameObjects.Graphics;
  private readonly hitTargets = new Set<string>();
  private aim: Point = { x: 0, y: -1 };
  private start = -Infinity;

  constructor(scene: Phaser.Scene) {
    this.graphic = scene.add.graphics().setDepth(4);
  }

  update(
    now: number, origin: Point, input: InputSnapshot,
    targets: readonly (Damageable & { position: Point })[],
  ): Point {
    const { attack } = input.buttons;
    if (now - this.start >= windupMs + activeMs + recoveryMs && (attack.held || attack.pressed)) {
      this.start = now;
      this.aim = input.aim;
      this.hitTargets.clear();
    }

    const elapsed = now - this.start;
    const angle = Math.atan2(this.aim.y, this.aim.x);
    this.graphic.clear();
    if (elapsed < windupMs) {
      this.draw(origin, angle - halfAngle, angle + halfAngle, 0.15, 0x087383);
      return this.aim;
    }
    if (elapsed < windupMs + activeMs) {
      const progress = (elapsed - windupMs) / activeMs;
      const tip = angle - halfAngle + 2 * halfAngle * progress;
      this.draw(origin, Math.max(angle - halfAngle, tip - 0.85), tip + 0.12, 0.7, 0x087383);
      for (const target of targets) {
        if (target.health.current === 0 || this.hitTargets.has(target.id)) continue;
        const dx = target.position.x - origin.x;
        const dy = target.position.y - origin.y;
        const distance = Math.hypot(dx, dy);
        const forward = dx * this.aim.x + dy * this.aim.y;
        if (distance > range || forward < Math.cos(halfAngle) * distance) continue;
        this.hitTargets.add(target.id);
        target.takeDamage({ amount: damage, sourceId: "academy-player" });
      }
      return { x: Math.cos(tip), y: Math.sin(tip) };
    }
    return input.aim;
  }

  clear(): void {
    this.graphic.clear();
  }

  private draw(origin: Point, from: number, to: number, alpha: number, color: number): void {
    const { x, y } = origin;
    this.graphic.fillStyle(color, alpha * 0.5).beginPath().moveTo(x, y).arc(x, y, range, from, to)
      .closePath().fillPath();
    this.graphic.lineStyle(6, color, alpha).beginPath().arc(x, y, range, from, to).strokePath();
    this.graphic.lineStyle(2, 0xf1ffff, alpha).beginPath().arc(x, y, range - 2, from, to).strokePath();
  }
}
