import type Phaser from "phaser";
import { combatConfig } from "../config/combat";
import type { Point } from "../core/contracts";
import { normalize } from "../core/inputState";

export class EnemyRecoil {
  private elapsed = 0;
  private duration = 0;
  private intent = { x: 0, y: 0 };
  private stun = 0;
  private offset = { x: 0, y: 0 };

  constructor(private readonly body: Phaser.Physics.Arcade.Body) {}

  get stunned() { return this.elapsed < this.stun; }
  private get active() { return this.elapsed < this.duration; }

  // 首段只覆盖位移。照常计算追击、蓄力、冲刺与命中，退完恢复最新的移动速度。
  beforeAI() {
    if (this.active) this.body.setVelocity(this.intent.x, this.intent.y);
  }

  afterAI() {
    if (!this.active) return;
    this.intent = { x: this.body.velocity.x, y: this.body.velocity.y };
    this.move(1 / this.body.world.fps);
  }

  start(origin: Point, distance: number, stun: number, facing: Point) {
    const { center } = this.body;
    const dir = normalize(center.x - origin.x, center.y - origin.y, { x: -facing.x, y: -facing.y });
    this.displace({ x: dir.x * distance, y: dir.y * distance }, stun);
  }

  pull(center: Point) {
    const here = this.body.center;
    this.displace({ x: center.x - here.x, y: center.y - here.y }, 0);
  }

  private displace(offset: Point, stun: number) {
    const world = this.body.world;
    if (!this.active) {
      world.on("worldstep", this.step, this);
      this.intent = { x: this.body.velocity.x, y: this.body.velocity.y };
    }
    this.offset = offset;
    this.stun = Math.max(stun, this.stun - this.elapsed);
    this.duration = Math.max(this.stun, combatConfig.enemyHit.pushDuration);
    this.elapsed = 0;
    if (this.stunned) {
      this.intent = { x: 0, y: 0 };
      this.body.setImmovable(false);
    }
    this.move(1 / world.fps);
  }

  stop() {
    this.body.world.off("worldstep", this.step, this);
    this.duration = this.stun = 0;
    this.body.stop();
  }

  private step(dt: number) {
    this.elapsed += dt;
    if (this.elapsed + 1e-9 >= this.duration) {
      this.stop();
      this.body.setVelocity(this.intent.x, this.intent.y);
      return;
    }
    const { x, y } = this.offset;
    const { blocked, touching } = this.body;
    if ([blocked, touching].some(side =>
      (x < 0 && side.left) || (x > 0 && side.right) ||
      (y < 0 && side.up) || (y > 0 && side.down)
    )) this.offset = { x: 0, y: 0 };
    this.move(dt);
  }

  private move(dt: number) {
    // 用相邻物理步的剩余距离差计算速度，最后一步只走完余量。
    const remaining = (t: number) => Math.max(0, 1 - t / combatConfig.enemyHit.pushDuration) ** 2;
    const rate = (remaining(this.elapsed) - remaining(this.elapsed + dt)) / dt;
    this.body.setVelocity(this.offset.x * rate, this.offset.y * rate);
  }
}
