import type Phaser from "phaser";
import type { Point } from "../core/contracts";
import { textures } from "../core/assets";

export class WeaponMount {
  readonly sprite: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, private readonly offset: number) {
    this.sprite = scene.add.image(0, 0, textures.sword).setOrigin(0.14, 0.5).setDepth(3);
  }

  update(origin: Point, aim: Point): void {
    this.sprite.setPosition(origin.x + aim.x * this.offset, origin.y + aim.y * this.offset);
    this.sprite.setRotation(Math.atan2(aim.y, aim.x));
  }
}
