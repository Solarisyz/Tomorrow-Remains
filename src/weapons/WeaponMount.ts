import { angleOffset, behindPlayer, frameDirection } from "../player/Facing";
import { swordGeometry } from "./SwordGeometry";
import type Phaser from "phaser";
import type { Point } from "../core/contracts";
import type { AttackPose } from "../player/AttackPose";
import { textures } from "../core/assets";

export class WeaponMount {
  readonly sprite: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, private readonly offset: number) {
    this.sprite = scene.add.image(0, 0, textures.sword)
      .setOrigin(swordGeometry.grip, 0.5)
      .setDisplaySize(swordGeometry.width, 20)
      .setDepth(3);
  }

  get tip(): Point {
    const { x, y, rotation, displayWidth, originX } = this.sprite;
    // 108 px 原图中剑尖距右边缘 1 px，剑柄中心即贴图原点。
    const reach = (swordGeometry.tip - originX) * displayWidth;
    return { x: x + Math.cos(rotation) * reach, y: y + Math.sin(rotation) * reach };
  }

  update(origin: Point, aim: Point, grip?: Point, pose?: AttackPose): void {
    const angle = Math.atan2(aim.y, aim.x);
    const depth = behindPlayer(aim) ? 1.5 : 3;
    if (this.sprite.depth !== depth) this.sprite.setDepth(depth);
    if (grip) this.sprite.setPosition(grip.x, grip.y);
    else this.sprite.setPosition(origin.x + aim.x * this.offset, origin.y + aim.y * this.offset);
    if (pose?.elevation !== undefined) {
      this.sprite.setRotation((aim.x < 0 ? Math.PI : 0) - Math.sign(aim.x) * pose.elevation + angleOffset(angle));
      return;
    }
    const tilt = frameDirection(aim) === 2 ? pose?.frontTilt ?? 0 : 0;
    this.sprite.setRotation(angle - tilt);
  }
}
