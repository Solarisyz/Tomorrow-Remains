import { gardenCellAt, gardenGrid, gardenWalkable } from "../config/skyGarden";
import type { Point } from "../core/contracts";

export type GardenAttackPath = {
  readonly origin: Point;
  readonly direction: Point;
  readonly length: number;
};

export function attackPathPoint(path: GardenAttackPath, distance: number): Point {
  return {
    x: path.origin.x + path.direction.x * distance,
    y: path.origin.y + path.direction.y * distance,
  };
}

export function clipGardenAttack(
  tiles: readonly string[], origin: Point, direction: Point, reach: number, clearance: number,
): GardenAttackPath {
  const path = { origin, direction, length: reach };
  const end = attackPathPoint(path, reach);
  const [left, top] = gardenCellAt({
    x: Math.min(origin.x, end.x) - clearance, y: Math.min(origin.y, end.y) - clearance,
  });
  const [right, bottom] = gardenCellAt({
    x: Math.max(origin.x, end.x) + clearance, y: Math.max(origin.y, end.y) + clearance,
  });
  const { x, y, tileWidth, tileHeight } = gardenGrid;
  let length = reach;
  // 将不可行走瓦片扩展半个身体宽度，再求中心路径进入瓦片的最早距离。
  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      if (gardenWalkable(tiles, column, row)) continue;
      const min = { x: x + column * tileWidth - clearance, y: y + row * tileHeight - clearance };
      const max = { x: min.x + tileWidth + 2 * clearance, y: min.y + tileHeight + 2 * clearance };
      length = Math.min(length, boxEntry(origin, direction, min, max, length));
    }
  }
  return { ...path, length };
}

export function boxEntry(origin: Point, direction: Point, min: Point, max: Point, reach: number): number {
  let enter = 0;
  let exit = reach;
  for (const axis of ["x", "y"] as const) {
    const speed = direction[axis];
    if (Math.abs(speed) < 1e-9) {
      if (origin[axis] <= min[axis] || origin[axis] >= max[axis]) return reach;
      continue;
    }
    const a = (min[axis] - origin[axis]) / speed;
    const b = (max[axis] - origin[axis]) / speed;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return enter < exit ? enter : reach;
}

export function attackContact(
  path: GardenAttackPath, from: number, to: number, target: Point, radius: number,
): Point | undefined {
  const ahead = (target.x - path.origin.x) * path.direction.x + (target.y - path.origin.y) * path.direction.y;
  const nearest = attackPathPoint(path, Math.max(from, Math.min(to, ahead)));
  if (Math.hypot(nearest.x - target.x, nearest.y - target.y) <= radius) return nearest;
}
