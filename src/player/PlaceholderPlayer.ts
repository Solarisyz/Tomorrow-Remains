import type Phaser from "phaser";
import { combatConfig } from "../config/combat";
import config from "../config/game.json";
import { characterEFrameSize, runFrameSize, shionTextures, textures, type PlayerCharacter } from "../core/assets";
import type { InputSnapshot, Point } from "../core/contracts";
import { attackFrame, type AttackPose } from "./AttackPose";
import { characterEHand, characterERunFrameCount, characterERunRows } from "./CharacterEHands";
import { dodgeFrame } from "./DodgePose";
import { RunCycle } from "./RunCycle";
import { shionAttackGrip, shionIdleGrip, shionRunGrip } from "./ShionFrames";

const player = config.player;
const footOffset = 8;
// 角色 E 的脚底支点和持剑手心，单位为原图像素。
const idle = { size: 256, displaySize: 100, footX: 128, footY: 230, hand: { x: 180, y: 147 } };
const idle8 = { size: characterEFrameSize, displaySize: 116, footX: 256, footY: 462 };
const directionCount = 8;
const directionAngle = 2 * Math.PI / directionCount;
const run = { size: runFrameSize, displaySize: 116, footX: 128, footY: 224 };

export class PlaceholderPlayer {
  readonly collider: Phaser.GameObjects.Zone;
  readonly body: Phaser.Physics.Arcade.Body;
  readonly sprite: Phaser.GameObjects.Image;
  character: PlayerCharacter = "rin";
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly rinTexture: string;
  private readonly spriteOffsetY: number;
  private readonly hasEightDirections: boolean;
  private readonly hasRun: boolean;
  private facingFrame = 6; // 八向图的正上方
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
    this.rinTexture = texture;
    this.spriteOffsetY = texture === textures.player ? -8 : footOffset;
    this.sprite = scene.add.image(
      x, y + this.spriteOffsetY, texture, this.hasEightDirections ? this.facingFrame : undefined,
    ).setDepth(2);
    if (texture !== textures.player) {
      const layout = this.hasEightDirections ? idle8 : idle;
      this.hand = this.hasEightDirections ? characterEHand(this.facingFrame) : idle.hand;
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

  move(input: InputSnapshot, facing = input.aim, dodge?: Point, attacking = false): void {
    const { x, y } = dodge ?? input.move;
    const multiplier = dodge ? combatConfig.dodgeSpeedMultiplier
      : attacking ? combatConfig.attackMoveSpeedMultiplier : 1;
    const speed = player.moveSpeed * multiplier;
    this.body.setVelocity(x * speed, y * speed);
    this.moving = x !== 0 || y !== 0;
    if (this.hasEightDirections || this.character === "shion") {
      const sector = Math.round(Math.atan2(facing.y, facing.x) / directionAngle);
      this.facingFrame = (sector + directionCount) % directionCount;
    }
  }

  syncVisual(aim: Point, pose?: AttackPose, dodgeProgress?: number): void {
    const { x, y } = this.position;
    const travel = Math.hypot(x - this.shadow.x, y + footOffset - this.shadow.y);
    this.shadow.setPosition(x, y + footOffset);
    const shion = this.character === "shion";
    this.sprite.setPosition(x, y + (shion ? footOffset : this.spriteOffsetY));
    if (!this.hasEightDirections && !shion) {
      if (this.sprite.texture.key !== this.rinTexture) {
        this.sprite.setTexture(this.rinTexture).setOrigin(0.5).setScale(1);
        this.hand = undefined;
        if (this.rinTexture === textures.characterEIdle) {
          this.sprite.setOrigin(idle.footX / idle.size, idle.footY / idle.size)
            .setDisplaySize(idle.displaySize, idle.displaySize);
          this.hand = idle.hand;
        }
      }
      this.sprite.setFlipX(aim.x < 0);
      return;
    }

    const step = this.cycle.advance(travel, (this.hasRun || shion) && this.moving && dodgeProgress === undefined,
      this.sprite.scene.time.now);
    if (dodgeProgress !== undefined) {
      const frame = dodgeFrame(this.facingFrame, dodgeProgress);
      if (shion) {
        this.showFrame(shionTextures.dodge, Number(frame.key), run, frame.flip);
      } else {
        const texture = this.sprite.scene.textures.get(textures.characterEDodge);
        if (!texture.has(frame.key)) texture.add(frame.key, 0, frame.x, frame.y, frame.width, frame.height);
        this.sprite.setTexture(textures.characterEDodge, frame.key).setScale(0.32).setFlipX(frame.flip)
          .setOrigin(frame.originX, frame.originY);
      }
      this.sprite.setY(y + footOffset - 6 * frame.lift);
      this.shadow.setScale(1.1 - 0.2 * frame.lift, 0.85).setAlpha(1 - 0.35 * frame.lift);
      this.hand = undefined;
      return;
    }
    const lift = this.cycle.lift;
    this.shadow.setScale(1 - 0.12 * lift, 1 - 0.18 * lift).setAlpha(1 - 0.24 * lift);
    const direction = this.facingFrame;
    if (pose) {
      const frame = attackFrame(direction, pose.column);
      if (shion) {
        this.showFrame(frame.vertical ? shionTextures.verticalAttack : shionTextures.attack, frame.key, run, frame.flip);
        this.hand = shionAttackGrip(frame.vertical, frame.key);
      } else {
        const sheet = frame.vertical ? textures.characterEVerticalAttack : textures.characterEAttack;
        const texture = this.sprite.scene.textures.get(sheet);
        const key = String(frame.key);
        if (!texture.has(key)) texture.add(key, 0, frame.x, frame.y, frame.width, frame.height);
        this.sprite.setTexture(sheet, key).setScale(frame.scale).setFlipX(frame.flip)
          .setOrigin(frame.originX, frame.originY);
        this.hand = frame.hand;
      }
      this.sprite.setPosition(x + aim.x * pose.forward, y + footOffset + aim.y * pose.forward - pose.lift);
      this.shadow.setScale(1.2, 1).setAlpha(1 - pose.lift / 25);
      return;
    }
    if (step === undefined) {
      this.showFrame(shion ? shionTextures.idle : textures.characterEIdle8, direction, idle8, false);
      this.hand = shion ? shionIdleGrip(direction) : characterEHand(direction);
      return;
    }

    const row = characterERunRows[direction];
    const frame = row * characterERunFrameCount + step;
    const flip = direction >= 3 && direction <= 5;
    this.showFrame(shion ? shionTextures.run : textures.characterERun, frame, run, flip);
    this.hand = shion ? shionRunGrip(frame, flip) : characterEHand(direction, step);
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
