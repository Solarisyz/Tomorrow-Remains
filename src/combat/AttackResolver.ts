import { combatConfig } from "../config/combat";
import type { Point } from "../core/contracts";
import type { AttackBox, AttackData, CombatTarget } from "./CombatTypes";

export function inAttack(origin: Point, facing: Point, target: Point, attack: { readonly hitbox: AttackBox }): boolean {
  const { length, width, centerOffset } = attack.hitbox;
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const forward = dx * facing.x + dy * facing.y;
  const lateral = dx * facing.y - dy * facing.x;
  return Math.abs(forward - centerOffset) <= length / 2 + 1e-9 && Math.abs(lateral) <= width / 2 + 1e-9;
}

export function resolveAttack(
  attack: AttackData, origin: Point, facing: Point,
  targets: readonly CombatTarget[], hit: Set<string>,
): void {
  const { baseAttack, bonusDamage } = combatConfig;
  const amount = baseAttack * attack.damageMultiplier * (1 + bonusDamage);
  for (const target of targets) {
    if (hit.has(target.id) || !inAttack(origin, facing, target.position, attack)) continue;
    hit.add(target.id);
    target.takeDamage({ amount, sourceId: attack.id });
  }
}
