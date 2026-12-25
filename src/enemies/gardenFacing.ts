import type { Point } from "../core/contracts";

export type GardenFacing = "down" | "left" | "right" | "up";

export const gardenFacingVector = {
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
} satisfies Record<GardenFacing, Point>;

const minTravel = 0.15; // 世界像素
const turnRatio = 1.2; // 斜角附近保留上一轴，直到另一轴明显占优。

function cardinal(direction: Point, horizontal: boolean): GardenFacing {
  if (horizontal) return direction.x < 0 ? "left" : "right";
  return direction.y < 0 ? "up" : "down";
}

export function gardenMovementFacing(travel: Point, previous: GardenFacing): GardenFacing {
  const x = Math.abs(travel.x);
  const y = Math.abs(travel.y);
  if (Math.max(x, y) < minTravel) return previous;
  const wasHorizontal = previous === "left" || previous === "right";
  return cardinal(travel, wasHorizontal ? x * turnRatio >= y : x >= y * turnRatio);
}

export function gardenAttackFacing(direction: Point): GardenFacing {
  return cardinal(direction, Math.abs(direction.x) >= Math.abs(direction.y));
}
