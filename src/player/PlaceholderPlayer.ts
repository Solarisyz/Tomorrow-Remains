import type Phaser from "phaser";
import config from "../config/game.json";
import { textures } from "../core/assets";
import type { InputSnapshot, Point } from "../core/contracts";

const player = config.player;

export class PlaceholderPlayer {
  readonly collider: Phaser.GameObjects.Zone;
  readonly body: Phaser.Physics.Arcade.Body;
  readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;

  constructor(scene: Phaser.Scene) {
    const { x, y } = player.spawn;
    this.collider = scene.add.zone(x, y, player.body.width, player.body.height);
    scene.physics.add.existing(this.collider);
    this.body = this.collider.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.shadow = scene.add.ellipse(x, y + 8, 54, 20, 0x070b15, 0.65);
    this.sprite = scene.add.image(x, y - 8, textures.player).setDepth(2);
  }

  get position(): Point {
    return this.body.center;
  }

  move(input: InputSnapshot): void {
    this.body.setVelocity(input.move.x * player.moveSpeed, input.move.y * player.moveSpeed);
  }

  syncVisual(aim: Point): void {
    const { x, y } = this.position;
    this.shadow.setPosition(x, y + 8);
    this.sprite.setPosition(x, y - 8).setFlipX(aim.x < 0);
  }
}
