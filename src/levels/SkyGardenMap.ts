import Phaser from "phaser";
import type { CombatTarget } from "../combat/CombatTypes";
import {
  gardenCellAt, gardenCenter, gardenGrid, gardenObstacles, gardenWalkable, isGardenObstacle,
  type Cell, type GardenObstacleKind,
} from "../config/skyGarden";
import { textures } from "../core/assets";
import type { DamageRequest, DamageResult, Point } from "../core/contracts";
import { Health } from "../core/Health";

const adjacent: readonly Cell[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const { x, y, tileWidth: w, tileHeight: h } = gardenGrid;
type Obstacle = CombatTarget & {
  cell: Cell;
  kind: GardenObstacleKind;
  hp: Health;
  wall: Phaser.GameObjects.Zone;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
};

export class SkyGardenMap {
  readonly walls: Phaser.Physics.Arcade.StaticGroup;
  readonly viewWidth: number;
  readonly viewHeight: number;
  private readonly tiles: string[];
  private readonly width: number;
  private readonly distances: Int16Array;
  private readonly obstacles = new Set<Obstacle>();
  private goal = -1;

  constructor(private readonly scene: Phaser.Scene, tiles: readonly string[], theme: number) {
    this.tiles = [...tiles];
    this.width = tiles[0].length;
    this.distances = new Int16Array(this.width * tiles.length);
    this.walls = scene.physics.add.staticGroup();
    const mapWidth = this.width * w;
    const mapHeight = tiles.length * h;
    scene.physics.world.setBounds(x, y, mapWidth, mapHeight);
    this.viewWidth = Math.max(scene.scale.gameSize.width, mapWidth + x * 2);
    this.viewHeight = Math.max(scene.scale.gameSize.height, mapHeight + y * 2);
    const sky = scene.add.image(this.viewWidth / 2, this.viewHeight / 2, textures.gardenSky).setDepth(-10);
    sky.setScale(Math.max(this.viewWidth / sky.width, this.viewHeight / sky.height));
    const base = scene.add.graphics().setDepth(-8);
    const surface = scene.add.graphics().setDepth(-7);
    const detail = scene.add.graphics().setDepth(-6);

    const tileColors = [[0xfffbf1, 0xeaf3f6], [0xe8f9f6, 0xf6fcff], [0xfef6f0, 0xe6edfa]][theme];
    const deckColor = [0x9abed4, 0x80b7bd, 0x9eabce][theme];
    for (const [row, line] of tiles.entries()) {
      for (const [column, tile] of Array.from(line).entries()) {
        const px = x + column * w;
        const py = y + row * h;
        if (!gardenWalkable(tiles, column, row)) {
          const wall = scene.add.zone(px + w / 2, py + h / 2, w, h);
          this.walls.add(wall);
          if (isGardenObstacle(tile)) this.addObstacle([column, row], tile, wall);
        }
        if (tile === "~") continue;
        base.fillStyle(0x243c64, 0.2).fillRect(px + 9, py + 20, w + 2, h + 13);
        base.fillStyle(deckColor).fillRect(px, py + 6, w, h + 10);
        if (tile === "W") {
          this.drawPoolTile(surface, detail, column, row, px, py);
          continue;
        }
        const color = tile === "+" ? 0xb7e0ee : tileColors[(row * 3 + column * 7) % 5 === 0 ? 1 : 0];
        surface.fillStyle(color, tile === "+" ? 0.88 : 1).fillRect(px, py, w, h);
        surface.lineStyle(1, 0x9fb8cc, 0.42).strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
        surface.lineStyle(1, 0xffffff, 0.68).lineBetween(px + 1, py + 1, px + w - 1, py + 1);
        if (tile === "+") {
          surface.lineStyle(2, 0xf5ffff, 0.64).lineBetween(px + 7, py + 46, px + 42, py + 11);
          surface.lineStyle(1, 0xf5ffff, 0.72).lineBetween(px + 30, py + 46, px + 50, py + 26);
        }
        this.drawRails(detail, column, row, px, py);
      }
    }
    drawFloorMarkings(detail, theme);

    // Loose pavers split off the deck into the air below the plane of play.
    const fragments = scene.add.graphics().setDepth(-9);
    const positions = [
      [[80, 264], [1055, 127], [1138, 114], [909, 649], [317, 656]],
      [[95, 220], [1329, 130], [1390, 656], [1131, 698], [404, 705]],
      [[91, 566], [108, 619], [1250, 789], [1575, 685], [1425, 155], [445, 90]],
    ][theme];
    for (const [index, [fx, fy]] of positions.entries()) {
      const lift = 8 + index % 3 * 2;
      fragments.fillStyle(0x4a83ac, 0.35).fillPoints(diamond(fx + 3, fy + lift + 4, 23, 9), true);
      fragments.fillStyle(0x91b7d0).fillPoints(diamond(fx, fy + 4, 23, 9), true);
      fragments.fillStyle(0xeef9ff).fillPoints(diamond(fx, fy, 23, 9), true);
      fragments.lineStyle(1, 0xfcffff).strokePoints(diamond(fx, fy, 23, 9), true);
    }
  }

  private addObstacle(cell: Cell, kind: GardenObstacleKind, wall: Phaser.GameObjects.Zone): void {
    const position = gardenCenter(cell);
    const { frame, hp, width, height } = gardenObstacles[kind];
    const sprite = this.scene.add.image(position.x, position.y + h / 2 - 3, textures.gardenFixtures, frame)
      .setOrigin(0.5, 1).setDisplaySize(width, height).setDepth(-4);
    const shadow = this.scene.add.ellipse(position.x + 4, position.y + 15, width, 22, 0x2f4e79, 0.26)
      .setDepth(-5);
    const health = new Health(hp);
    const obstacle: Obstacle = {
      id: `obstacle-${cell[0]}-${cell[1]}`, cell, kind, position, hp: health, wall, sprite, shadow,
      get health() { return health.state; },
      takeDamage: (damage) => this.damageObstacle(obstacle, damage),
    };
    this.obstacles.add(obstacle);
  }

  visibleObstacles(origin: Point): CombatTarget[] {
    return [...this.obstacles].filter(obstacle => this.lineClear(origin, obstacle.position, 0, obstacle.cell));
  }

  private damageObstacle(obstacle: Obstacle, damage: DamageRequest): DamageResult {
    const result = obstacle.hp.takeDamage(damage);
    if (result.applied === 0) return result;
    if (!result.defeated) {
      obstacle.sprite.setTintFill(0xffefc8);
      this.scene.tweens.add({
        targets: obstacle.sprite, x: obstacle.position.x + 3, duration: 50, yoyo: true,
        onComplete: () => obstacle.sprite.clearTint(),
      });
      return result;
    }

    const [column, row] = obstacle.cell;
    const line = this.tiles[row];
    this.tiles[row] = line.slice(0, column) + "." + line.slice(column + 1);
    this.goal = -1;
    this.obstacles.delete(obstacle);
    this.walls.remove(obstacle.wall, true, true);
    obstacle.sprite.destroy();
    obstacle.shadow.destroy();

    const { x: px, y: py } = obstacle.position;
    const color = gardenObstacles[obstacle.kind].color;
    const debris = this.scene.add.graphics({ x: px, y: py }).setDepth(4);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const distance = 12 + i % 3 * 5;
      debris.fillStyle(i % 2 === 0 ? color : 0xfff5d9)
        .fillPoints(diamond(Math.cos(angle) * distance, Math.sin(angle) * distance, 5, 3), true);
    }
    this.scene.tweens.add({ targets: debris, alpha: 0, scale: 1.85, angle: 26, duration: 340, onComplete: () => debris.destroy() });
    return result;
  }

  private drawPoolTile(
    surface: Phaser.GameObjects.Graphics, border: Phaser.GameObjects.Graphics,
    column: number, row: number, px: number, py: number,
  ): void {
    const lane = row % 2 === 0;
    surface.fillStyle(lane ? 0x32b8d5 : 0x41c4df).fillRect(px, py, w, h);
    surface.lineStyle(1, 0x45a6c4, 0.38).strokeRect(px + 1, py + 1, w - 2, h - 2);
    const rippleX = px + 6 + (column * 13 + row * 5) % 22;
    surface.lineStyle(2, 0xddffff, 0.55).lineBetween(rippleX, py + 13, rippleX + 22, py + 13);
    surface.lineStyle(1, 0xe9ffff, 0.46).lineBetween(rippleX + 9, py + 34, rippleX + 23, py + 34);
    if (lane) surface.lineStyle(2, 0xf7ffff, 0.47).lineBetween(px, py + h / 2, px + w, py + h / 2);

    const top = this.tiles[row - 1]?.[column] !== "W";
    const bottom = this.tiles[row + 1]?.[column] !== "W";
    const left = this.tiles[row]?.[column - 1] !== "W";
    const right = this.tiles[row]?.[column + 1] !== "W";
    border.fillStyle(0x185e7a, 0.38);
    if (top) border.fillRect(px, py, w, 13);
    if (bottom) border.fillRect(px, py + h - 11, w, 11);
    if (left) border.fillRect(px, py, 11, h);
    if (right) border.fillRect(px + w - 11, py, 11, h);
    border.fillStyle(0xf7ffff);
    if (top) border.fillRect(px, py, w, 6);
    if (bottom) border.fillRect(px, py + h - 6, w, 6);
    if (left) border.fillRect(px, py, 6, h);
    if (right) border.fillRect(px + w - 6, py, 6, h);
  }

  private drawRails(g: Phaser.GameObjects.Graphics, column: number, row: number, px: number, py: number): void {
    const hasFloor = (c: number, r: number) => this.tiles[r]?.[c] && this.tiles[r][c] !== "~";
    if (!hasFloor(column, row - 1)) rail(g, px, py, px + w, py);
    if (!hasFloor(column, row + 1)) rail(g, px, py + h, px + w, py + h);
    if (!hasFloor(column - 1, row)) rail(g, px, py, px, py + h);
    if (!hasFloor(column + 1, row)) rail(g, px + w, py, px + w, py + h);
  }

  trackPlayer(point: Point): void {
    const [column, row] = gardenCellAt(point);
    const cell = row * this.width + column;
    if (cell === this.goal || !gardenWalkable(this.tiles, column, row)) return;
    this.goal = cell;
    this.distances.fill(-1);
    this.distances[cell] = 0;
    const frontier = [cell];
    for (let i = 0; i < frontier.length; i++) {
      const index = frontier[i];
      const c = index % this.width;
      const r = Math.floor(index / this.width);
      for (const [dc, dr] of adjacent) {
        const next = (r + dr) * this.width + c + dc;
        if (!gardenWalkable(this.tiles, c + dc, r + dr) || this.distances[next] >= 0) continue;
        this.distances[next] = this.distances[index] + 1;
        frontier.push(next);
      }
    }
  }

  chase(from: Point, target: Point): Point {
    if (this.lineClear(from, target, 13)) return target;
    const [c, r] = gardenCellAt(from);
    const distance = this.distances[r * this.width + c];
    for (const [dc, dr] of adjacent) {
      const nextDistance = this.distances[(r + dr) * this.width + c + dc];
      if (!gardenWalkable(this.tiles, c + dc, r + dr) || nextDistance !== distance - 1 || nextDistance < 0) continue;
      const next = gardenCenter([c + dc, r + dr]);
      if (this.lineClear(from, next, 12)) return next;
      return gardenCenter([c, r]);
    }
    return target;
  }

  blocked(point: Point): boolean {
    return !gardenWalkable(this.tiles, ...gardenCellAt(point));
  }

  lineClear(from: Point, to: Point, clearance = 0, endCell?: Cell): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(distance / 9));
    const sideX = distance ? -dy / distance * clearance : 0;
    const sideY = distance ? dx / distance * clearance : 0;
    for (let step = 0; step <= steps; step++) {
      const px = from.x + dx * step / steps;
      const py = from.y + dy * step / steps;
      for (const side of clearance ? [-1, 0, 1] : [0]) {
        const [c, r] = gardenCellAt({ x: px + sideX * side, y: py + sideY * side });
        if (endCell?.[0] === c && endCell[1] === r) continue;
        if (!gardenWalkable(this.tiles, c, r)) return false;
      }
    }
    return true;
  }
}

function diamond(x: number, y: number, w: number, h: number): Point[] {
  return [{ x: x - w, y }, { x, y: y - h }, { x: x + w, y }, { x, y: y + h }];
}

function rail(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number): void {
  g.fillStyle(0x97ecf3, 0.72).fillPoints([
    { x: x1, y: y1 }, { x: x2, y: y2 }, { x: x2, y: y2 - 9 }, { x: x1, y: y1 - 9 },
  ], true);
  g.lineStyle(3, 0x527f9c, 0.85).lineBetween(x1, y1, x2, y2);
  g.lineStyle(2, 0xf0ffff).lineBetween(x1, y1 - 9, x2, y2 - 9);
  g.fillStyle(0x68a9bc).fillRect(x1 - 2, y1 - 9, 4, 11).fillRect(x2 - 2, y2 - 9, 4, 11);
}

function drawFloorMarkings(g: Phaser.GameObjects.Graphics, theme: number): void {
  if (theme === 1) {
    for (const row of [1, 8]) {
      const left = gardenCenter([4, row]);
      const right = gardenCenter([17, row]);
      g.lineStyle(6, 0x71abae, 0.2).lineBetween(left.x, left.y, right.x, right.y);
      for (const column of [4, 8, 12, 16]) {
        const at = gardenCenter([column, row]);
        g.fillStyle(0x6aa4a9, 0.24).fillPoints(diamond(at.x, at.y, 17, 8), true);
      }
    }
    return;
  }
  const at = gardenCenter(theme === 0 ? [9, 4] : [12, 4]);
  const radius = theme === 0 ? 54 : 75;
  const color = theme === 0 ? 0x529ea8 : 0x767eb6;
  g.fillStyle(color, 0.11).fillCircle(at.x, at.y, radius);
  g.lineStyle(2, color, 0.32).strokeCircle(at.x, at.y, radius).strokeCircle(at.x, at.y, radius - 8);
  g.lineStyle(2, color, 0.38).strokePoints(diamond(at.x, at.y, radius - 12, radius - 12), true);
  g.fillStyle(color, 0.2).fillPoints(diamond(at.x, at.y, 19, 19), true);
}
