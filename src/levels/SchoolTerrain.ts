import type { SchoolBounds } from "../config/floatingSchool";
import { gardenMonsterBodySize } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import type { GardenActivityArea } from "./GardenNavigation";
import type { GardenBattlefield } from "./GardenBattlefield";
import { boxEntry, type GardenAttackPath } from "./gardenAttackPath";

const clearance = gardenMonsterBodySize / 2 - 0.05;
const waypointPadding = clearance + 4;

export class SchoolTerrain implements GardenBattlefield {
  readonly navigation = this;
  private readonly corners: Point[];
  private readonly paths: number[][];

  constructor(private readonly bounds: SchoolBounds, private readonly walls: readonly SchoolBounds[]) {
    this.corners = walls.flatMap(([left, top, right, bottom]) =>
      [left - waypointPadding, right + waypointPadding].flatMap(x =>
        [top - waypointPadding, bottom + waypointPadding].map(y => ({ x, y }))))
      .filter(point => this.canStand(point));
    this.paths = this.corners.map((from, index) => this.corners.flatMap((to, other) =>
      other !== index && this.canTravel(from, to) ? [other] : []));
  }

  blocked({ x, y }: Point): boolean {
    const [left, top, right, bottom] = this.bounds;
    return x < left || x > right || y < top || y > bottom
      || this.walls.some(([x1, y1, x2, y2]) => x >= x1 && x <= x2 && y >= y1 && y <= y2);
  }

  canStand({ x, y }: Point): boolean {
    const [left, top, right, bottom] = this.bounds;
    return x >= left + clearance && x <= right - clearance && y >= top + clearance && y <= bottom - clearance
      && !this.walls.some(([x1, y1, x2, y2]) =>
        x > x1 - clearance && x < x2 + clearance && y > y1 - clearance && y < y2 + clearance);
  }

  attackPath(origin: Point, direction: Point, reach: number, padding: number): GardenAttackPath {
    const [left, top, right, bottom] = this.bounds;
    let length = reach;
    if (direction.x !== 0) {
      const edge = direction.x > 0 ? right - padding : left + padding;
      length = Math.min(length, (edge - origin.x) / direction.x);
    }
    if (direction.y !== 0) {
      const edge = direction.y > 0 ? bottom - padding : top + padding;
      length = Math.min(length, (edge - origin.y) / direction.y);
    }
    for (const [x1, y1, x2, y2] of this.walls) {
      length = boxEntry(origin, direction, { x: x1 - padding, y: y1 - padding },
        { x: x2 + padding, y: y2 + padding }, length);
    }
    return { origin, direction, length: Math.max(0, length) };
  }

  lineClear(from: Point, to: Point): boolean {
    return this.clear(from, to, 0);
  }

  canTravel(from: Point, to: Point): boolean {
    return this.clear(from, to, clearance);
  }

  chase(from: Point, target: Point): Point | undefined {
    return this.route(from, target)?.[0];
  }

  route(from: Point, target: Point, area?: GardenActivityArea): Point[] | undefined {
    const inArea = (point: Point) => !area || Math.hypot(point.x - area.center.x, point.y - area.center.y) <= area.radius;
    if (!inArea(from) || !inArea(target)) return;
    if (this.canTravel(from, target)) return [target];

    // 拐点和连线由实际碰撞矩形生成，直线被拦时沿能容纳身体的路线绕行。
    const links = new Map<number, number>();
    const queue: number[] = [];
    for (const [index, corner] of this.corners.entries()) {
      if (!inArea(corner) || !this.canTravel(from, corner)) continue;
      links.set(index, -1);
      queue.push(index);
    }
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head];
      if (this.canTravel(this.corners[index], target)) {
        const points = [target];
        for (let at = index; at !== -1; at = links.get(at)!) points.push(this.corners[at]);
        return points.reverse();
      }
      for (const next of this.paths[index]) {
        if (links.has(next) || !inArea(this.corners[next])) continue;
        links.set(next, index);
        queue.push(next);
      }
    }
  }

  private clear(from: Point, to: Point, padding: number): boolean {
    const x = to.x - from.x;
    const y = to.y - from.y;
    const distance = Math.hypot(x, y);
    return distance < 1e-6 || this.attackPath(from, { x: x / distance, y: y / distance }, distance, padding)
      .length >= distance - 1e-6;
  }
}
