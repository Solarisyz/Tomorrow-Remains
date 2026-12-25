import { gardenCellAt, gardenCenter, gardenMonsterBodySize, gardenWalkable, type Cell } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import { clipGardenAttack } from "./gardenAttackPath";

const adjacent: readonly Cell[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// 允许贴墙平移时 Arcade 浮点误差造成的亚像素交叠。
const clearance = gardenMonsterBodySize / 2 - 0.05;
export type GardenActivityArea = { readonly center: Point; readonly radius: number };

function insideArea(point: Point, area: GardenActivityArea): boolean {
  return Math.hypot(point.x - area.center.x, point.y - area.center.y) <= area.radius;
}

export class GardenNavigation {
  private readonly width: number;
  private readonly distances: Int16Array;
  private goal = -1;

  constructor(private readonly tiles: readonly string[]) {
    this.width = tiles[0].length;
    this.distances = new Int16Array(this.width * tiles.length).fill(-1);
  }

  invalidate(): void {
    this.goal = -1;
  }

  track(target: Point): void {
    const [column, row] = gardenCellAt(target);
    if (!gardenWalkable(this.tiles, column, row)) return;
    const cell = row * this.width + column;
    if (cell === this.goal) return;
    this.goal = cell;
    this.fillDistances(this.distances, cell);
  }

  private fillDistances(distances: Int16Array, cell: number, area?: GardenActivityArea): void {
    distances.fill(-1);
    distances[cell] = 0;
    const frontier = [cell];
    for (let index = 0; index < frontier.length; index++) {
      const at = frontier[index];
      const c = at % this.width;
      const r = Math.floor(at / this.width);
      for (const [dc, dr] of adjacent) {
        const next = (r + dr) * this.width + c + dc;
        if (!gardenWalkable(this.tiles, c + dc, r + dr) || distances[next] >= 0) continue;
        if (area && !insideArea(gardenCenter([c + dc, r + dr]), area)) continue;
        distances[next] = distances[at] + 1;
        frontier.push(next);
      }
    }
  }

  canTravel(from: Point, to: Point): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length <= 1e-6) return true;
    const direction = { x: dx / length, y: dy / length };
    return clipGardenAttack(this.tiles, from, direction, length, clearance).length >= length - 1e-6;
  }

  chase(from: Point, target: Point): Point | undefined {
    if (this.canTravel(from, target)) return target;
    const [c, r] = gardenCellAt(from);
    if (!gardenWalkable(this.tiles, c, r)) return;
    const distance = this.distances[r * this.width + c];
    if (distance < 0) return;
    for (const [dc, dr] of adjacent) {
      const next: Cell = [c + dc, r + dr];
      const [nc, nr] = next;
      if (!gardenWalkable(this.tiles, nc, nr) || this.distances[nr * this.width + nc] !== distance - 1) continue;
      const center = gardenCenter(next);
      if (this.canTravel(from, center)) return center;
    }
    const center = gardenCenter([c, r]);
    if (this.canTravel(from, center)) return center;
  }

  route(from: Point, target: Point, area?: GardenActivityArea): Point[] | undefined {
    if (area && (!insideArea(from, area) || !insideArea(target, area))) return;
    if (this.canTravel(from, target)) return [target];
    const start = gardenCellAt(from);
    const end = gardenCellAt(target);
    if (!gardenWalkable(this.tiles, ...start) || !gardenWalkable(this.tiles, ...end)) return;
    const first = gardenCenter(start);
    const last = gardenCenter(end);
    if (area && (!insideArea(first, area) || !insideArea(last, area))) return;
    if (!this.canTravel(from, first) || !this.canTravel(last, target)) return;

    // 每条待机路线独立搜索，保留追击共享的玩家距离场。
    const distances = new Int16Array(this.distances.length);
    this.fillDistances(distances, end[1] * this.width + end[0], area);
    let [c, r] = start;
    let distance = distances[r * this.width + c];
    if (distance < 0) return;
    const points = [first];
    while (distance > 0) {
      const next = adjacent.find(([dc, dr]) =>
        gardenWalkable(this.tiles, c + dc, r + dr) && distances[(r + dr) * this.width + c + dc] === distance - 1);
      if (!next) return;
      c += next[0];
      r += next[1];
      points.push(gardenCenter([c, r]));
      distance--;
    }
    points.push(target);
    const route: Point[] = [];
    let origin = from;
    for (let i = 0; i < points.length; i++) {
      // 跳过已经可以直达的中间格，让拐角之间的路线更平顺。
      while (i + 1 < points.length && this.canTravel(origin, points[i + 1])) i++;
      origin = points[i];
      route.push(origin);
    }
    return route;
  }
}
