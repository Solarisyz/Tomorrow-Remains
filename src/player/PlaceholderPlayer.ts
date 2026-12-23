import type Phaser from "phaser";
import config from "../config/game.json";
import { textures } from "../core/assets";
import type { InputSnapshot, Point } from "../core/contracts";

const player = config.player;
const footOffset = 8;
const idleOriginY = 230 / 256;
const idleDisplaySize = 100;

export class PlaceholderPlayer {
  readonly collider: Phaser.GameObjects.Zone;
  readonly body: Phaser.Physics.Arcade.Body;
  readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly spriteOffsetY: number;

  constructor(scene: Phaser.Scene) {
    const { x, y } = player.spawn;
    this.collider = scene.add.zone(x, y, player.body.width, player.body.height);
    scene.physics.add.existing(this.collider);
    this.body = this.collider.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.shadow = scene.add.ellipse(x, y + footOffset, 54, 20, 0x070b15, 0.65);
    const hasCharacterEIdle = scene.textures.exists(textures.characterEIdle);
    this.spriteOffsetY = hasCharacterEIdle ? footOffset : -8;
    this.sprite = scene.add.image(
      x, y + this.spriteOffsetY, hasCharacterEIdle ? textures.characterEIdle : textures.player,
    ).setDepth(2);
    if (hasCharacterEIdle) {
      this.sprite.setOrigin(0.5, idleOriginY).setDisplaySize(idleDisplaySize, idleDisplaySize);
    }
  }

  get position(): Point {
    return this.body.center;
  }

  move(input: InputSnapshot): void {
    this.body.setVelocity(input.move.x * player.moveSpeed, input.move.y * player.moveSpeed);
  }

  syncVisual(aim: Point): void {
    const { x, y } = this.position;
    this.shadow.setPosition(x, y + footOffset);
    this.sprite.setPosition(x, y + this.spriteOffsetY).setFlipX(aim.x < 0);
  }
}
