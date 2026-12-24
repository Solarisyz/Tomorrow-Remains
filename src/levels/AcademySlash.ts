import { inAttack } from "../combat/AttackResolver";
import { TipTrail } from "../combat/SwordTrail";
import Phaser from "phaser";
import { attackPose, type AttackPose } from "../player/AttackPose";
import { initialFacing } from "../core/inputState";
import { longswordAttacks } from "../weapons/longswordAttacks";
import { academy } from "../config/academy";
import type { Damageable, InputSnapshot, Point } from "../core/contracts";

const { damage, windupMs, activeMs, recoveryMs } = academy.attack;
const duration = windupMs + activeMs + recoveryMs;

export class AcademySlash {
  private readonly tipTrail = new TipTrail();
  private readonly graphic: Phaser.GameObjects.Graphics;
  private readonly hitTargets = new Set<string>();
  facing: Point = initialFacing;
  pose?: AttackPose;
  private stage = 0;
  private start = -Infinity;

  constructor(scene: Phaser.Scene) {
    this.graphic = scene.add.graphics().setDepth(4);
  }

  isAttacking(now: number): boolean {
    return now - this.start < duration;
  }

  cancelForDodge(now: number): boolean {
    if (now - this.start < windupMs + activeMs) return false;
    this.start = -Infinity;
    this.stage = 0;
    this.pose = undefined;
    this.hitTargets.clear();
    this.clear();
    return true;
  }

  update(
    now: number, origin: Point, input: InputSnapshot,
    targets: readonly (Damageable & { position: Point })[],
  ): void {
    const { attack } = input.buttons;
    if (!this.isAttacking(now) && (attack.held || attack.pressed)) {
      this.stage = now - this.start > duration + recoveryMs ? 1 : this.stage % longswordAttacks.length + 1;
      this.start = now;
      this.facing = input.aim;
      this.hitTargets.clear();
    }

    const elapsed = now - this.start;
    this.pose = attackPose(this.stage, elapsed, windupMs, windupMs + activeMs, duration, this.facing);
    this.graphic.clear();
    if (elapsed < windupMs) return;
    if (elapsed < windupMs + activeMs) {
      const strike = longswordAttacks[this.stage - 1];
      for (const target of targets) {
        if (target.health.current === 0 || this.hitTargets.has(target.id)) continue;
        if (!inAttack(origin, this.facing, target.position, strike)) continue;
        this.hitTargets.add(target.id);
        target.takeDamage({ amount: damage, sourceId: "academy-player" });
      }
      return;
    }
    if (!this.pose) this.facing = input.aim;
  }

  // 等待武器跟手后读取本帧剑尖。
  drawTrail(now: number, tip: Point): void {
    if (!this.pose) return this.tipTrail.reset();
    const elapsed = now - this.start;
    const swing = Math.min(1, Math.max(0, (elapsed - windupMs) / activeMs));
    const recovery = Math.max(0, (elapsed - windupMs - activeMs) / recoveryMs);
    this.tipTrail.render(this.graphic, tip, this.facing, this.stage, Math.min(1, elapsed / windupMs), swing, recovery);
  }

  clear(): void {
    this.tipTrail.reset();
    this.graphic.clear();
  }
}
