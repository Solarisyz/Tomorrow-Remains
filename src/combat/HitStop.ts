import type Phaser from "phaser";
import { combatConfig } from "../config/combat";
import type { Hit } from "./DamageResolver";

export class HitStop {
  private remaining = 0;
  frozen = false;

  bind(scene: Phaser.Scene) {
    const begin = (_time: number, delta: number) => this.beginFrame(scene, delta);
    scene.events.on("preupdate", begin);
    scene.events.once("shutdown", () => scene.events.off("preupdate", begin));
  }

  reset() {
    this.remaining = 0;
    this.frozen = false;
  }

  request(hit: Pick<Hit, "applied" | "kind" | "segment">) {
    if (hit.applied <= 0 || hit.kind === "enemy") return;
    const { hitStop, finisherHitStop } = combatConfig.enemyHit;
    const duration = hit.kind === "normal" && hit.segment === 3 ? finisherHitStop : hitStop;
    // 同一帧扫到多个敌人只停一次。
    this.remaining = Math.max(this.remaining, duration);
  }

  perfectDodge() {
    this.remaining = Math.max(this.remaining, combatConfig.perfectDodge.hitStop);
  }

  advance(dt: number) {
    // 按最近的完整渲染帧取整，避免高刷新率下按固定帧数缩短停顿。
    this.frozen = this.remaining > 0 && this.remaining >= dt / 2;
    this.remaining = this.frozen ? Math.max(0, this.remaining - dt) : 0;
  }

  private beginFrame(scene: Phaser.Scene, delta: number) {
    const { physics: { world }, tweens, events } = scene;
    if (world.isPaused) {
      this.frozen = false;
      return;
    }
    this.advance(delta / 1000);
    if (!this.frozen) return;
    // Arcade 和补间先于场景 update 运行。只冻结这次物理步，不占用菜单的暂停状态。
    const scale = tweens.timeScale;
    world.pause();
    tweens.timeScale = 0;
    events.once("update", () => {
      world.resume();
      tweens.timeScale = scale;
    });
  }
}
