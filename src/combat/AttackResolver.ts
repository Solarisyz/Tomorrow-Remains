import type { Point } from "../core/contracts";
import type { AttackBox } from "./CombatTypes";

export function inAttack(origin: Point, facing: Point, target: Point, attack: { readonly hitbox: AttackBox }, meleeRadius = 0): boolean {
  const { length, width, centerOffset } = attack.hitbox;
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const forward = dx * facing.x + dy * facing.y;
  const lateral = dx * facing.y - dy * facing.x;
  const near = Math.max(0, centerOffset - length / 2 - meleeRadius);
  return forward >= near - 1e-9 && forward <= centerOffset + length / 2 + 1e-9 && Math.abs(lateral) <= width / 2 + 1e-9;
}
