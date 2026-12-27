import { EnemyRecoil } from "./EnemyRecoil";
import Phaser from "phaser";
import type { AcademyEnemyConfig } from "../config/academy";
import type { Damageable, DamageRequest, DamageResult, Point } from "../core/contracts";
import { Health } from "../core/Health";
import { normalize } from "../core/inputState";

const attackColor = 0xf16f42;
const beamColor = 0xba408a;
const robotSize = { width: 34, height: 30 };
type Action = "approach" | "charge" | "recover";

export class AcademyRobot implements Damageable {
  readonly meleeRadius = Math.min(robotSize.width, robotSize.height) / 2;
  readonly collider: Phaser.GameObjects.Zone;
  private readonly recoil: EnemyRecoil;
  private readonly body: Phaser.Physics.Arcade.Body;
  private readonly healthPool: Health;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Rectangle;
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly warning: Phaser.GameObjects.Graphics;
  private action: Action = "approach";
  private deadline = 0;
  private direction: Point = { x: 0, y: 1 };

  constructor(
    private readonly scene: Phaser.Scene, readonly id: string,
    private readonly config: AcademyEnemyConfig, { x, y }: Point,
  ) {
    this.healthPool = new Health(config.health);
    this.collider = scene.add.zone(x, y, robotSize.width, robotSize.height);
    scene.physics.add.existing(this.collider);
    this.body = this.collider.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.recoil = new EnemyRecoil(this.body);
    const key = `academy-${config.kind}`;
    if (!scene.textures.exists(key)) bakeRobot(scene, key, config.kind === "scout");
    this.shadow = scene.add.ellipse(x, y + 8, 48, 16, 0x152a51, 0.26);
    this.sprite = scene.add.image(x, y - 11, key).setDepth(1);
    this.bar = scene.add.rectangle(x, y - 44, 42, 6, 0x1d2d52).setDepth(2);
    this.fill = scene.add.rectangle(x - 20, y - 44, 40, 4, config.kind === "scout" ? 0xff9860 : 0xe990df)
      .setOrigin(0, 0.5).setDepth(3);
    this.warning = scene.add.graphics();
  }

  get position(): Point {
    return this.body.center;
  }

  get health() {
    return this.healthPool.state;
  }

  pull(center: Point) {
    if (this.health.current > 0) this.recoil.pull(center);
  }

  knockback(origin: Point, distance: number, stun = 0) {
    this.recoil.start(origin, distance, stun, this.direction);
    if (stun <= 0) return;
    this.action = "approach";
    this.warning.clear();
  }

  update(now: number, player: Point): number {
    const { x, y } = this.position;
    const dx = player.x - x;
    const dy = player.y - y;
    const distance = Math.hypot(dx, dy);
    const bob = this.config.kind === "sentry" ? Math.sin(now / 135) * 3 : 0;
    this.sprite.setPosition(x, y - 11 + bob);
    this.shadow.setPosition(x, y + 8);
    this.bar.setPosition(x, y - 44 + bob);
    this.fill.setPosition(x - 20, y - 44 + bob);

    if (this.recoil.stunned) return 0;
    this.recoil.beforeAI();
    const damage = this.updateAction(now, dx, dy, distance);
    this.recoil.afterAI();
    return damage;
  }

  private updateAction(now: number, dx: number, dy: number, distance: number): number {
    if (this.action === "recover" && now >= this.deadline) this.action = "approach";
    if (this.action === "approach") {
      this.direction = normalize(dx, dy, this.direction);
      this.sprite.setFlipX(dx < 0);
      this.warning.clear();
      if (distance > this.config.reach - 5) {
        this.body.setVelocity(this.direction.x * this.config.speed, this.direction.y * this.config.speed);
        return 0;
      }
      this.body.setVelocity(0);
      this.body.setImmovable(true);
      this.action = "charge";
      this.deadline = now + this.config.windupMs;
    }

    if (this.action === "charge" && now >= this.deadline) {
      this.action = "recover";
      this.deadline = now + this.config.recoveryMs;
      this.body.setImmovable(false);
      this.drawWarning(1, true);
      return this.hits(dx, dy, distance) ? this.config.damage : 0;
    }
    if (this.action === "charge") {
      this.drawWarning(1 - (this.deadline - now) / this.config.windupMs, false);
    } else if (this.deadline - now < this.config.recoveryMs - 120) {
      this.warning.clear();
    }
    return 0;
  }

  takeDamage(request: DamageRequest): DamageResult {
    const result = this.healthPool.takeDamage(request);
    if (result.applied === 0) return result;
    this.fill.setScale(result.health.current / result.health.max, 1);
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setAlpha(1).setTintFill(0xffffff);
    if (result.defeated) {
      this.recoil.stop();
      this.body.enable = false;
      this.warning.destroy();
      this.shadow.destroy();
      this.bar.destroy();
      this.fill.destroy();
      this.scene.tweens.add({
        targets: this.sprite, alpha: 0, scale: 0.75, y: this.sprite.y - 13, duration: 170,
        onComplete: () => this.sprite.destroy(),
      });
    } else {
      this.scene.tweens.add({
        targets: this.sprite, alpha: 1, duration: 95, onComplete: () => this.sprite.clearTint(),
      });
    }
    return result;
  }

  private hits(dx: number, dy: number, distance: number): boolean {
    if (this.config.kind === "scout") return distance <= this.config.reach;
    const along = dx * this.direction.x + dy * this.direction.y;
    const side = Math.abs(dx * this.direction.y - dy * this.direction.x);
    return along >= 0 && along <= this.config.beamLength && side <= this.config.beamWidth / 2;
  }

  private drawWarning(progress: number, fired: boolean): void {
    const { x, y } = this.position;
    const warning = this.warning.clear();
    if (this.config.kind === "scout") {
      const radius = this.config.reach;
      warning.fillStyle(attackColor, fired ? 0.55 : 0.16).fillCircle(x, y, radius);
      warning.lineStyle(2, attackColor, 0.92).strokeCircle(x, y, radius);
      warning.fillStyle(attackColor, 0.22).fillCircle(x, y, radius * progress);
      return;
    }
    const line = new Phaser.Geom.Line(
      x, y, x + this.direction.x * this.config.beamLength, y + this.direction.y * this.config.beamLength,
    );
    const [edge] = Phaser.Geom.Intersects.GetLineToRectangle(line, this.body.world.bounds);
    if (edge) line.setTo(x, y, edge.x, edge.y);
    warning.lineStyle(this.config.beamWidth, beamColor, fired ? 0.8 : 0.18).strokeLineShape(line);
    warning.lineStyle(fired ? 8 : 2, fired ? 0xffe8fd : beamColor, 0.9).strokeLineShape(line);
    if (!fired) warning.fillStyle(beamColor, 0.78).fillCircle(
      x + (line.x2 - x) * progress, y + (line.y2 - y) * progress, 4,
    );
  }
}

function bakeRobot(scene: Phaser.Scene, key: string, scout: boolean): void {
  const g = scene.add.graphics();
  const navy = 0x22375b;
  if (scout) {
    g.fillStyle(navy).fillRoundedRect(9, 30, 12, 24, 5).fillRoundedRect(43, 30, 12, 24, 5);
    g.fillStyle(0xc16c4b).fillRoundedRect(12, 37, 5, 12, 2).fillRoundedRect(47, 37, 5, 12, 2);
    g.fillStyle(navy).fillRoundedRect(15, 18, 34, 33, 9);
    g.fillStyle(0xf6aa6d).fillRoundedRect(18, 17, 28, 28, 7);
    g.fillStyle(0xffdcb4).fillRoundedRect(21, 17, 22, 10, 4);
    g.fillStyle(navy).fillRoundedRect(20, 28, 24, 12, 5);
    g.fillStyle(0xffd177).fillCircle(27, 34, 2).fillCircle(37, 34, 2);
    g.fillStyle(0xfff0db).fillRect(26, 21, 12, 2);
  } else {
    g.fillStyle(navy).fillRoundedRect(3, 26, 58, 16, 7);
    g.fillStyle(0x8c78c1).fillRoundedRect(6, 26, 52, 10, 5);
    g.fillStyle(0xf0b4ff).fillRect(7, 32, 10, 2).fillRect(47, 32, 10, 2);
    g.fillStyle(navy).fillEllipse(32, 32, 38, 33);
    g.fillStyle(0xe1d7fa).fillEllipse(32, 28, 33, 25);
    g.fillStyle(0x8362b6).fillEllipse(32, 32, 24, 18);
    g.fillStyle(navy).fillEllipse(32, 33, 19, 13);
    g.fillStyle(0xf4a3de).fillCircle(32, 33, 4);
    g.fillStyle(0xffffff).fillCircle(30, 31, 1.5).fillRect(25, 20, 13, 2);
  }
  g.generateTexture(key, 64, 64);
  g.destroy();
}
