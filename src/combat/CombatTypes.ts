import type { Damageable, Point } from "../core/contracts";

export interface AttackBox {
  readonly length: number;
  readonly width: number;
  /** 从玩家物理中心沿锁定朝向到矩形中心的世界像素距离。 */
  readonly centerOffset: number;
}

export type AttackData = {
  readonly id: string;
  readonly displayName: string;
  readonly totalDuration: number;
  readonly activeStart: number;
  readonly activeEnd: number;
  readonly combo?: readonly [number, number];
  readonly cancel: readonly [number, number];
  readonly damageMultiplier: number;
  readonly hitbox: AttackBox;
};

export interface CombatTarget extends Damageable {
  readonly position: Point;
  /** 近身时取目标朝剑刃方向的身体边缘，不增加侧向和远端射程。 */
  readonly meleeRadius?: number;
  pull?(center: Point): void;
  knockback?(origin: Point, distance: number, stunSeconds?: number): void;
}
