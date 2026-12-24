import type Phaser from "phaser";
import config from "../config/game.json";
import { characterEFrameSize, runFrameSize, textures } from "../core/assets";
import type { InputSnapshot, Point } from "../core/contracts";
import { RunCycle } from "./RunCycle";

const player = config.player;
const footOffset = 8;
// 角色 E 的脚底支点和持剑手心，单位为原图像素。
const idle = { size: 256, displaySize: 100, footX: 128, footY: 230, hand: { x: 180, y: 147 } };
const idle8 = { size: characterEFrameSize, displaySize: 116, footX: 256, footY: 462 };
// 顺时针排列，从屏幕右侧开始。手心坐标相对于每格左上角。
const idle8Hands: readonly Point[] = [
  { x: 311, y: 264 }, { x: 355, y: 292 }, { x: 152, y: 287 }, { x: 169, y: 269 },
  { x: 190, y: 249 }, { x: 135, y: 269 }, { x: 359, y: 266 }, { x: 383, y: 268 },
];
const directionCount = idle8Hands.length;
const directionAngle = 2 * Math.PI / directionCount;
const southeastFrame = 1;
const run = { size: runFrameSize, displaySize: 116, footX: 128, footY: 224 };
// 跑步图从上到下为右、右下、下、上、右上。左侧三个方向镜像对应行。
const runRows = [0, 1, 2, 1, 0, 4, 3, 4];
const runHands: readonly Point[][] = [
  [{ x: 192, y: 91 }, { x: 178, y: 114 }, { x: 196, y: 89 }, { x: 194, y: 87 }, { x: 188, y: 95 }, { x: 186, y: 91 }],
  [{ x: 185, y: 108 }, { x: 172, y: 119 }, { x: 170, y: 107 }, { x: 170, y: 111 }, { x: 173, y: 116 }, { x: 173, y: 95 }],
  [{ x: 117, y: 108 }, { x: 113, y: 116 }, { x: 97, y: 101 }, { x: 99, y: 99 }, { x: 96, y: 104 }, { x: 116, y: 99 }],
  [{ x: 160, y: 62 }, { x: 156, y: 78 }, { x: 155, y: 50 }, { x: 156, y: 60 }, { x: 155, y: 78 }, { x: 160, y: 52 }],
  [{ x: 186, y: 72 }, { x: 178, y: 84 }, { x: 172, y: 54 }, { x: 183, y: 63 }, { x: 166, y: 61 }, { x: 184, y: 63 }],
];

export class PlaceholderPlayer {
  readonly collider: Phaser.GameObjects.Zone;
  readonly body: Phaser.Physics.Arcade.Body;
  readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly spriteOffsetY: number;
  private readonly hasEightDirections: boolean;
  private readonly hasRun: boolean;
  private facingFrame = southeastFrame;
  private readonly cycle = new RunCycle();
  private moving = false;
  private hand?: Point;

  constructor(scene: Phaser.Scene) {
    const { x, y } = player.spawn;
    this.collider = scene.add.zone(x, y, player.body.width, player.body.height);
    scene.physics.add.existing(this.collider);
    this.body = this.collider.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.shadow = scene.add.ellipse(x, y + footOffset, 54, 20, 0x070b15, 0.65);
    this.hasEightDirections = scene.textures.exists(textures.characterEIdle8);
    this.hasRun = scene.textures.exists(textures.characterERun);
    const texture = this.hasEightDirections ? textures.characterEIdle8
      : scene.textures.exists(textures.characterEIdle) ? textures.characterEIdle : textures.player;
    this.spriteOffsetY = texture === textures.player ? -8 : footOffset;
    this.sprite = scene.add.image(
      x, y + this.spriteOffsetY, texture, this.hasEightDirections ? this.facingFrame : undefined,
    ).setDepth(2);
    if (texture !== textures.player) {
      const layout = this.hasEightDirections ? idle8 : idle;
      this.hand = this.hasEightDirections ? idle8Hands[this.facingFrame] : idle.hand;
      this.sprite.setOrigin(layout.footX / layout.size, layout.footY / layout.size)
        .setDisplaySize(layout.displaySize, layout.displaySize);
    }
  }

  get position(): Point {
    return this.body.center;
  }

  get weaponGrip(): Point | undefined {
    const { sprite } = this;
    if (!this.hand) return undefined;
    const dx = (this.hand.x - sprite.displayOriginX) * sprite.scaleX;
    return {
      x: sprite.x + (sprite.flipX ? -dx : dx),
      y: sprite.y + (this.hand.y - sprite.displayOriginY) * sprite.scaleY,
    };
  }

  move(input: InputSnapshot): void {
    const { x, y } = input.move;
    this.body.setVelocity(x * player.moveSpeed, y * player.moveSpeed);
    this.moving = x !== 0 || y !== 0;
    if (this.hasEightDirections && this.moving) {
      const sector = Math.round(Math.atan2(y, x) / directionAngle);
      this.facingFrame = (sector + directionCount) % directionCount;
    }
  }

  syncVisual(aim: Point): void {
    const { x, y } = this.position;
    const travel = Math.hypot(x - this.shadow.x, y + footOffset - this.shadow.y);
    this.shadow.setPosition(x, y + footOffset);
    this.sprite.setPosition(x, y + this.spriteOffsetY);
    if (!this.hasEightDirections) {
      this.sprite.setFlipX(aim.x < 0);
      return;
    }

    const step = this.cycle.advance(travel, this.hasRun && this.moving, this.sprite.scene.time.now);
    const lift = this.cycle.lift;
    this.shadow.setScale(1 - 0.12 * lift, 1 - 0.18 * lift).setAlpha(1 - 0.24 * lift);
    const direction = this.facingFrame;
    if (step === undefined) {
      this.showFrame(textures.characterEIdle8, direction, idle8, false);
      this.hand = idle8Hands[direction];
      return;
    }

    const row = runRows[direction];
    const hands = runHands[row];
    this.showFrame(textures.characterERun, row * hands.length + step, run, direction >= 3 && direction <= 5);
    this.hand = hands[step];
  }

  private showFrame(key: string, frame: number, layout: typeof run, flip: boolean): void {
    if (this.sprite.texture.key !== key) {
      this.sprite.setTexture(key, frame)
        .setOrigin(layout.footX / layout.size, layout.footY / layout.size)
        .setDisplaySize(layout.displaySize, layout.displaySize);
    } else if (Number(this.sprite.frame.name) !== frame) {
      this.sprite.setFrame(frame, false, false);
    }
    this.sprite.setFlipX(flip);
  }
}
