import { gardenMonsterSpacing as spacing } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import { normalize } from "../core/inputState";
import type { GardenNavigation } from "../levels/GardenNavigation";

type Neighbor = { readonly id: string; readonly position: Point };

export function moveAlong(from: Point, direction: Point, distance: number): Point {
  return { x: from.x + direction.x * distance, y: from.y + direction.y * distance };
}

export function turnDirection(direction: Point, radians: number): Point {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: direction.x * cos - direction.y * sin, y: direction.x * sin + direction.y * cos };
}

export function gardenCrowd(self: Neighbor, neighbors: readonly Neighbor[]) {
  const from = self.position;
  const index = neighbors.indexOf(self);
  let x = 0;
  let y = 0;
  let crowded = false;
  for (const [peerIndex, peer] of neighbors.entries()) {
    if (peer === self) continue;
    const dx = from.x - peer.position.x;
    const dy = from.y - peer.position.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= spacing.radius) continue;
    crowded ||= distance < spacing.crowdedDistance;
    const sign = self.id < peer.id ? -1 : 1;
    // 同点时同一对异种得到相反的让位方向。
    const fallback = (index + peerIndex) % 2 ? { x: sign, y: 0 } : { x: 0, y: sign };
    const direction = normalize(dx, dy, fallback);
    const weight = 1 - distance / spacing.radius;
    x += direction.x * weight;
    y += direction.y * weight;
  }
  return { push: { x, y }, crowded };
}

export function gardenSteer(
  navigation: GardenNavigation, from: Point, destination: Point | undefined, push: Point, speed: number,
): Point {
  const strength = Math.min(1, Math.hypot(push.x, push.y));
  const away = normalize(push.x, push.y);
  if (destination) {
    const dx = destination.x - from.x;
    const dy = destination.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0.5) {
      const advance = normalize(dx, dy);
      const influence = strength * 0.60;
      const steer = normalize(advance.x + away.x * influence, advance.y + away.y * influence);
      for (const direction of [steer, advance]) {
        const step = Math.min(distance, spacing.probe);
        if (navigation.canTravel(from, moveAlong(from, direction, step))) {
          return moveAlong({ x: 0, y: 0 }, direction, Math.min(speed, distance * 12));
        }
      }
    }
  }
  if (strength > 0) {
    for (const angle of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
      const direction = turnDirection(away, angle);
      if (navigation.canTravel(from, moveAlong(from, direction, spacing.probe))) {
        return moveAlong({ x: 0, y: 0 }, direction, spacing.idleSpeed * strength);
      }
    }
  }
  return { x: 0, y: 0 };
}

export function gardenRetreat(
  navigation: GardenNavigation, from: Point, toward: Point, player: Point, distance: number, standOff: number,
): Point | undefined {
  const away = { x: -toward.x, y: -toward.y };
  const step = Math.min(56, Math.max(spacing.probe, standOff - distance));
  for (const length of [step, Math.min(step, spacing.probe)]) {
    for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
      const next = moveAlong(from, turnDirection(away, angle), length);
      if (Math.hypot(next.x - player.x, next.y - player.y) > distance && navigation.canTravel(from, next)) return next;
    }
  }
}
