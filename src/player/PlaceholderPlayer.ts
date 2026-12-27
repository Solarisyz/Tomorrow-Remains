import { dodgeFactor } from "../combat/Dodge";
import { hitFrame, knockbackSpeed, type HitPose } from "./HitReaction";
import { waveHeight } from "./SkillPose";
import { frameDirection } from "./Facing";
import type Phaser from "phaser";
import { combatConfig } from "../config/combat";
import config from "../config/game.json";
import { characterEFrameSize, runFrameSize, shionTextures, textures, type PlayerCharacter } from "../core/assets";
import type { InputSnapshot, Point } from "../core/contracts";
import { attackFrame, type AttackPose } from "./AttackPose";
import { characterEHand, characterERunFrameCount, characterERunRows } from "./CharacterEHands";
import { dodgeFrame } from "./DodgePose";
import { RunCycle } from "./RunCycle";
import { shionActionLayout, shionAttackGrip, shionIdleGrip, shionRunGrip } from "./ShionFrames";

const player = config.player;
const footOffset = 8;
// 角色 E 的脚底支点和持剑手心，单位为原图像素。
const idle = { size: 256, displaySize: 100, footX: 128, footY: 230, hand: { x: 180, y: 147 } };
const idle8 = { size: characterEFrameSize, displaySize: 116, footX: 256, footY: 462 };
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
  private evasion?: { direction: Point; speed: number; elapsed: number };
  private push?: { aim: Point; elapsed: number };
  private hand?: Point;

  constructor(scene: Phaser.Scene) {
    const { x, y } = player.spawn;
    this.collider = scene.add.zone(x, y, player.body.width, player.body.height);
    scene.physics.add.existing(this.collider);
    this.body = this.collider.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    const world = scene.physics.world;
    world.on("worldstep", this.advancePush, this);
    scene.events.once("shutdown", () => world.off("worldstep", this.advancePush, this));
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
    const x = sprite.flipX ? -dx : dx;
    const y = (this.hand.y - sprite.displayOriginY) * sprite.scaleY;
    const cos = Math.cos(sprite.rotation), sin = Math.sin(sprite.rotation);
    return { x: sprite.x + x * cos - y * sin, y: sprite.y + x * sin + y * cos };
  }

  // 仅调整出刺帧的显示重心，让握点落在腰高瞄准线上，不移动碰撞体。
  alignThrust(aim: Point): void {
    const grip = this.weaponGrip;
    if (!grip) return;
    const { x, y } = this.position;
    const lateral = (grip.y - y + waveHeight) * aim.x - (grip.x - x) * aim.y;
    this.sprite.x += aim.y * lateral;
    this.sprite.y -= aim.x * lateral;
  }

  move(input: InputSnapshot, facing = input.aim, dodge?: Point, attacking = false, base = player.moveSpeed, motion?: {factor:number;velocity?:Point}): void {
    // 普攻自动沿本段锁定方向前进，闪避取消时立即接管移动。
    const { x, y } = dodge ?? (attacking ? facing : input.move);
    const multiplier = attacking ? combatConfig.attackMoveSpeedMultiplier : 1;
    const speed = base * (motion?.factor ?? multiplier);
    this.push = undefined;
    if (dodge) {
      this.evasion ??= { direction: dodge, speed: base, elapsed: 0 };
      this.resumeDodge();
    } else {
      this.evasion = undefined;
      this.body.setVelocity(motion?.velocity?.x ?? x * speed, motion?.velocity?.y ?? y * speed);
    }
    this.moving = x !== 0 || y !== 0;
    if (this.hasEightDirections || this.character === "shion") {
      this.facingFrame = frameDirection(facing);
    }
  }

  syncVisual(aim: Point, pose?: AttackPose, dodgeProgress?: number, perfect?: number): void {
    const { x, y } = this.position;
    const travel = Math.hypot(x - this.shadow.x, y + footOffset - this.shadow.y);
    this.shadow.setPosition(x, y + footOffset);
    const shion = this.character === "shion";
    this.sprite.setRotation(0).setPosition(x, y + (shion ? footOffset : this.spriteOffsetY));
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
      const frame = dodgeFrame(this.facingFrame, dodgeProgress, perfect);
      if (shion) {
        this.showFrame(shionTextures.dodge, Number(frame.key), shionActionLayout, frame.flip);
      } else {
        const texture = this.sprite.scene.textures.get(textures.characterEDodge);
        if (!texture.has(frame.key)) texture.add(frame.key, 0, frame.x, frame.y, frame.width, frame.height);
        this.sprite.setTexture(textures.characterEDodge, frame.key).setScale(0.32).setFlipX(frame.flip)
          .setOrigin(frame.originX, frame.originY);
      }
      this.sprite.setY(y + footOffset - frame.heightOffset).setRotation(frame.lean);
      this.shadow.setScale(1.1 - 0.2 * frame.lift, 0.85).setAlpha(1 - 0.35 * frame.lift);
      this.hand = undefined;
      return;
    }
    const lift = this.cycle.lift;
    this.shadow.setScale(1 - 0.12 * lift, 1 - 0.18 * lift).setAlpha(1 - 0.24 * lift);
    const direction = pose?.direction ?? this.facingFrame;
    if (!shion && pose?.dash && (direction === 0 || direction === 4)) {
      // 双手握剑。两格的脚底支点和拳心均取自原始透明图。
      const thrust = pose.column === 1;
      const key = thrust ? "thrust" : "draw";
      const sheet = textures.characterEDash;
      const texture = this.sprite.scene.textures.get(sheet);
      if (!texture.has(key)) texture.add(key, 0, thrust ? 215 : 0, 0, thrust ? 220 : 215, 248);
      this.sprite.setTexture(sheet, key).setScale(0.39).setFlipX(direction === 4)
        .setOrigin(thrust ? 111 / 220 : 101 / 215, 230 / 248)
        .setPosition(x + aim.x * pose.forward, y + footOffset + aim.y * pose.forward - pose.lift);
      this.hand = thrust ? { x: 181, y: 116 } : { x: 64, y: 121 };
      this.shadow.setScale(1.16, 0.85);
      return;
    }
    if (pose) {
      const frame = attackFrame(direction, pose.column);
      if (shion) {
        this.showFrame(frame.vertical ? shionTextures.verticalAttack : shionTextures.attack, frame.key, shionActionLayout, frame.flip);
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
      this.sprite.setPosition(x + aim.x * pose.forward + (pose.shift?.x ?? 0),
        y + footOffset + aim.y * pose.forward - pose.lift + (pose.shift?.y ?? 0));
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
    this.showFrame(shion ? shionTextures.run : textures.characterERun, frame, shion ? shionActionLayout : run, flip);
    this.hand = shion ? shionRunGrip(frame, flip) : characterEHand(direction, step);
  }

  resumeDodge() {
    if (!this.evasion) return;
    const { direction, speed, elapsed } = this.evasion;
    const v = speed * dodgeFactor(elapsed, 1 / this.body.world.fps);
    this.body.setVelocity(direction.x * v, direction.y * v);
  }

  knockBack(aim: Point) {
    this.evasion = undefined;
    this.moving = false;
    this.push = { aim, elapsed: 0 };
    this.applyPush(1 / this.body.world.fps);
  }

  private advancePush(dt: number) {
    if (this.evasion) {
      this.evasion.elapsed += dt;
      this.resumeDodge();
    }
    if (!this.push) return;
    this.push.elapsed += dt;
    const { aim, elapsed } = this.push;
    const { blocked, touching } = this.body;
    const wall = (side: "left" | "right" | "up" | "down") => blocked[side] || touching[side];
    if (elapsed >= combatConfig.knockbackDuration ||
        (aim.x > 0 && wall("left")) || (aim.x < 0 && wall("right")) ||
        (aim.y > 0 && wall("up")) || (aim.y < 0 && wall("down"))) {
      this.push = undefined;
      this.body.stop();
      return;
    }
    this.applyPush(dt);
  }

  private applyPush(dt: number) {
    if (!this.push) return;
    const { aim, elapsed } = this.push;
    const speed = knockbackSpeed(elapsed, dt);
    this.body.setVelocity(-aim.x * speed, -aim.y * speed);
  }

  showHit(pose: HitPose) {
    const { x, y } = this.position;
    if (this.character === "shion") {
      this.showFrame(shionTextures.idle, pose.frame, idle8, false);
      this.hand = shionIdleGrip(pose.frame);
    } else {
      const frame = hitFrame(pose.frame, pose.column);
      const sheet = textures.characterEHurt;
      const texture = this.sprite.scene.textures.get(sheet);
      if (!texture.has(frame.key)) texture.add(frame.key, 0, frame.x, frame.y, frame.width, frame.height);
      this.sprite.setTexture(sheet, frame.key).setFlipX(frame.flip).setScale(0.293)
        .setOrigin(frame.originX, frame.originY);
      this.hand = frame.hand;
    }
    this.sprite.setPosition(x + pose.dx, y + footOffset + pose.dy);
    this.shadow.setScale(1 + pose.landing * 0.1, 1 - pose.weight * 0.16).setAlpha(1 - pose.weight * 0.16);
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
