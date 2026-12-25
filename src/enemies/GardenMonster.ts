import { EnemyRecoil } from "./EnemyRecoil";
import { combatConfig } from "../config/combat";
import Phaser from "phaser";
import type { CombatTarget } from "../combat/CombatTypes";
import { gardenLungeReach, gardenLungeSpeed, gardenMonsters, type GardenMonsterKind } from "../config/skyGarden";
import { textures } from "../core/assets";
import type { DamageRequest, DamageResult, Point } from "../core/contracts";
import { Health } from "../core/Health";
import { normalize } from "../core/inputState";
import type { SkyGardenMap } from "../levels/SkyGardenMap";

type Mode = "hunt" | "warning" | "lunge" | "recover";

export class GardenMonster implements CombatTarget {
  readonly collider: Phaser.GameObjects.Zone;
  private readonly recoil: EnemyRecoil;
  private readonly body: Phaser.Physics.Arcade.Body;
  private readonly hp: Health;
  private readonly spec: typeof gardenMonsters[GardenMonsterKind];
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private mode: Mode = "hunt";
  private next = 0;
  private target: Point;
  private origin: Point;
  private direction: Point = { x: 1, y: 0 };
  private chargeDistance = 0;
  private lungeHit = false;
  private flashUntil = 0;
  private time: number;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly id: string,
    private readonly kind: GardenMonsterKind,
    at: Point,
    private readonly phase: number,
    time: number,
    readonly group: number,
    private readonly onHit: (position: Point, amount: number) => void,
  ) {
    this.spec = gardenMonsters[kind];
    this.hp = new Health(this.spec.hp);
    this.origin = at;
    this.target = at;
    this.collider = scene.add.zone(at.x, at.y, 24, 24);
    scene.physics.add.existing(this.collider);
    this.body = this.collider.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.recoil = new EnemyRecoil(this.body);
    this.shadow = scene.add.ellipse(at.x, at.y, this.spec.width * 0.8, 16, 0x285472, 0.29);
    this.sprite = scene.add.image(at.x, at.y, textures.gardenMonsters, this.spec.frame)
      .setDepth(1).setOrigin(0.5, 1).setDisplaySize(this.spec.width, this.spec.height);
    this.marks = scene.add.graphics().setDepth(-2);
    this.bar = scene.add.graphics().setDepth(5);
    this.time = time;
    this.next = time + 200 + phase * 84;
    this.draw(time);
  }

  get health() { return this.hp.state; }
  get position(): Point { return this.body.center; }

  takeDamage(request: DamageRequest): DamageResult {
    const result = this.hp.takeDamage(request);
    if (result.applied > 0) {
      this.flashUntil = this.time + 105;
      this.onHit(this.position, result.applied);
    }
    return result;
  }

  knockback(origin: Point, distance: number, stun = combatConfig.enemyHit.skill.stun) {
    this.recoil.start(origin, distance, stun, this.direction);
    if (stun <= 0) return;
    this.mode = "hunt";
    this.marks.clear();
  }

  update(time: number, player: Point, map: SkyGardenMap, neighbors: readonly GardenMonster[], hit: (damage: number) => void): void {
    this.time = time;
    if (this.recoil.stunned) {
      this.draw(time);
      return;
    }
    this.recoil.beforeAI();
    const here = this.position;
    this.marks.clear();
    if (this.mode === "hunt") {
      const inRange = Phaser.Math.Distance.BetweenPoints(here, player) <= this.spec.range
        && map.lineClear(here, player, this.kind === "s" ? 12 : 0);
      if (inRange) {
        this.body.stop();
        if (time >= this.next) this.warn(time, player, map);
      } else {
        const to = map.chase(here, player);
        let dx = to.x - here.x;
        let dy = to.y - here.y;
        for (const other of neighbors) {
          if (other === this) continue;
          const ox = here.x - other.position.x;
          const oy = here.y - other.position.y;
          const gap = Math.hypot(ox, oy);
          if (gap > 1 && gap < 31) {
            dx += ox / gap * (31 - gap);
            dy += oy / gap * (31 - gap);
          }
        }
        const aim = normalize(dx, dy);
        this.body.setVelocity(aim.x * this.spec.speed, aim.y * this.spec.speed);
      }
    }
    if (this.mode === "warning") {
      if (time < this.next) this.drawWarning(time);
      else if (this.kind === "s") {
        this.mode = "lunge";
        this.next = time + this.chargeDistance / gardenLungeSpeed * 1000;
        this.lungeHit = false;
        this.body.setVelocity(this.direction.x * gardenLungeSpeed, this.direction.y * gardenLungeSpeed);
      } else {
        if (Phaser.Math.Distance.BetweenPoints(this.target, player) <= this.spec.radius
          && map.lineClear(this.target, player)
          && (this.kind === "b" || map.lineClear(here, player))) hit(this.spec.damage);
        this.impact(this.target, this.spec.radius, this.spec.color);
        this.recover(time);
      }
    }
    if (this.mode === "lunge") {
      if (!this.lungeHit && Phaser.Math.Distance.BetweenPoints(here, player) <= this.spec.radius
        && map.lineClear(here, player)) {
        this.lungeHit = true;
        hit(this.spec.damage);
      }
      if (time >= this.next || this.body.blocked.none === false) this.recover(time);
    }
    if (this.mode === "recover" && time >= this.next) this.mode = "hunt";
    this.recoil.afterAI();
    this.draw(time);
  }

  destroy(): void {
    this.recoil.stop();
    this.collider.destroy();
    this.shadow.destroy();
    this.sprite.destroy();
    this.marks.destroy();
    this.bar.destroy();
  }

  private warn(time: number, player: Point, map: SkyGardenMap): void {
    const { x, y } = this.position;
    this.mode = "warning";
    this.origin = { x, y };
    this.target = this.kind === "b" ? { ...player } : this.origin;
    this.next = time + this.spec.windupMs;
    if (this.kind !== "s") return;
    this.direction = normalize(player.x - x, player.y - y, { x: 1, y: 0 });
    this.chargeDistance = 0;
    for (let step = 8; step <= gardenLungeReach; step += 8) {
      const candidate = { x: x + step * this.direction.x, y: y + step * this.direction.y };
      if (!map.lineClear(this.origin, candidate, 12)) break;
      this.target = candidate;
      this.chargeDistance = step;
    }
  }

  private drawWarning(time: number): void {
    const { color, radius, windupMs } = this.spec;
    const progress = Phaser.Math.Clamp(1 - (this.next - time) / windupMs, 0, 1);
    const g = this.marks;
    const { x, y } = this.target;
    if (this.kind === "s") {
      const { x: ox, y: oy } = this.origin;
      g.lineStyle(radius * 2, 0x943922, 0.23).lineBetween(ox, oy, x, y);
      g.lineStyle(4, 0x9f3020, 0.9).lineBetween(ox, oy, x, y);
      g.lineStyle(9, color, 0.9).lineBetween(ox, oy, Phaser.Math.Linear(ox, x, progress), Phaser.Math.Linear(oy, y, progress));
      g.fillStyle(color, 0.8).fillCircle(x, y, 7);
      return;
    }
    g.fillStyle(color, 0.2).fillCircle(x, y, radius);
    g.lineStyle(3, color).strokeCircle(x, y, radius);
    g.fillStyle(color, 0.4).fillCircle(x, y, radius * progress);
    if (this.kind === "b") g.lineStyle(2, color, 0.55).strokeCircle(x, y, radius + 7);
  }

  private impact(point: Point, radius: number, color: number): void {
    const hit = this.scene.add.circle(point.x, point.y, radius, color, 0.5).setDepth(-1)
      .setStrokeStyle(3, color);
    this.scene.tweens.add({ targets: hit, alpha: 0, scale: 1.23, duration: 240, onComplete: () => hit.destroy() });
  }

  private recover(time: number): void {
    this.body.stop();
    this.mode = "recover";
    this.next = time + this.spec.recoveryMs;
  }

  private draw(time: number): void {
    const { x, y } = this.position;
    const lift = this.kind === "s" ? 1 : 9 + Math.sin(time / 185 + this.phase) * 3;
    this.shadow.setPosition(x, y + 6);
    this.sprite.setPosition(x, y + 5 - lift);
    if (time < this.flashUntil) this.sprite.setTintFill(0xfdf5e9);
    else this.sprite.clearTint();
    if (this.body.velocity.x !== 0) this.sprite.setFlipX(this.body.velocity.x < 0);
    const { current, max } = this.health;
    const yBar = y - lift - this.spec.height - 2;
    this.bar.clear().fillStyle(0x153852, 0.9).fillRoundedRect(x - 20, yBar, 40, 6, 3);
    this.bar.fillStyle(current === max ? 0x92e1e8 : 0xffae73).fillRect(x - 18, yBar + 2, 36 * current / max, 2);
  }
}
