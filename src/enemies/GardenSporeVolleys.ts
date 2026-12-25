import type Phaser from "phaser";
import { gardenMonsters, gardenSpores } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import { attackContact, attackPathPoint, type GardenAttackPath } from "../levels/gardenAttackPath";
import type { GardenBattlefield } from "../levels/GardenBattlefield";

export type GardenHit = (damage: number, sourceId: string, source: Point) => void;

type Volley = {
  sourceId: string;
  started: number;
  distance: number;
  paths: GardenAttackPath[];
  connected: boolean;
};

export class GardenSporeVolleys {
  private readonly marks: Phaser.GameObjects.Graphics;
  private volleys: Volley[] = [];

  constructor(scene: Phaser.Scene) {
    this.marks = scene.add.graphics().setDepth(4);
  }

  fire(paths: readonly GardenAttackPath[], started: number, sourceId: string): void {
    this.volleys.push({ sourceId, started, distance: 0, paths: paths.filter(path => path.length > 0), connected: false });
  }

  update(time: number, player: Point, map: GardenBattlefield, hit: GardenHit): void {
    this.marks.clear();
    const { speed, hitRadius, radius } = gardenSpores;
    const { color, damage } = gardenMonsters.b;
    for (const volley of this.volleys) {
      const distance = (time - volley.started) * speed / 1000;
      volley.paths = volley.paths.filter(path => {
        const reached = Math.min(distance, path.length);
        const contact = attackContact(path, volley.distance, reached, player, hitRadius);
        if (contact && map.lineClear(contact, player)) {
          if (!volley.connected) {
            volley.connected = true;
            hit(damage, volley.sourceId, contact);
          }
          return false;
        }
        if (distance >= path.length) return false;
        const point = attackPathPoint(path, distance);
        const tail = attackPathPoint(path, Math.max(0, distance - 12));
        this.marks.lineStyle(radius, color, 0.45).lineBetween(tail.x, tail.y, point.x, point.y);
        this.marks.fillStyle(color, 0.94).fillCircle(point.x, point.y, radius);
        this.marks.fillStyle(0xffeaff, 1).fillCircle(point.x, point.y, radius * 0.52);
        return true;
      });
      volley.distance = distance;
    }
    this.volleys = this.volleys.filter(volley => volley.paths.length > 0);
  }

  clear(): void {
    this.volleys = [];
    this.marks.clear();
  }
}
