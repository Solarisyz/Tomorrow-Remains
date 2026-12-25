import { prismGuard } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import { attackPathPoint, type GardenAttackPath } from "../levels/gardenAttackPath";

const frontalLimit = Math.cos(prismGuard.shieldHalfAngle * Math.PI / 180);

export function prismShieldCovers(origin: Point, facing: Point, attacker: Point): boolean {
  const x = attacker.x - origin.x;
  const y = attacker.y - origin.y;
  const distance = Math.hypot(x, y);
  return distance > 0 && x * facing.x + y * facing.y >= frontalLimit * distance;
}

export function prismSlamContact(path: GardenAttackPath, target: Point): Point | undefined {
  const x = target.x - path.origin.x;
  const y = target.y - path.origin.y;
  const forward = x * path.direction.x + y * path.direction.y;
  const lateral = x * path.direction.y - y * path.direction.x;
  if (forward < 0 || forward > path.length || Math.abs(lateral) > prismGuard.halfWidth) return;
  return attackPathPoint(path, forward);
}
