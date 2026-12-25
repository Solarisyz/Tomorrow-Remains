import { gardenAwareness } from "../config/skyGarden";
import type { Point } from "../core/contracts";

type Observer = { readonly group: number; readonly position: Point };

export class GardenAwareness {
  private readonly alertUntil = new Map<number, number>();

  update(time: number, player: Point, monsters: readonly Observer[], canSee: (from: Point, to: Point) => boolean): void {
    const { noticeRange, retainRange, abandonMs } = gardenAwareness;
    for (const { group, position } of monsters) {
      const distance = Math.hypot(player.x - position.x, player.y - position.y);
      const detects = this.alertUntil.has(group) ? distance <= retainRange
        : distance <= noticeRange && canSee(position, player);
      if (detects) this.alertUntil.set(group, time + abandonMs);
    }
    for (const [group, until] of this.alertUntil) {
      if (time >= until) this.alertUntil.delete(group);
    }
  }

  isAlert(group: number): boolean {
    return this.alertUntil.has(group);
  }
}
