import type Phaser from "phaser";
import type { Point } from "../core/contracts";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import type { WeaponMount } from "../weapons/WeaponMount";
import type { CombatController } from "./CombatController";
import { hitPose } from "../player/HitReaction";

export class PlayerImpact {
  private readonly sparks: Phaser.GameObjects.Graphics;
  private recovery?: Phaser.GameObjects.Image;
  private impact?: { aim: Point; time: number; shieldOnly: boolean; absorbed: boolean; fullPose: boolean };

  constructor(scene: Phaser.Scene) {
    this.sparks = scene.add.graphics().setDepth(5);
  }

  get active() { return !!this.impact; }

  start(aim: Point, player: PlaceholderPlayer, weapon: WeaponMount, combat: CombatController, shieldOnly: boolean, absorbed: boolean) {
    this.impact = { aim, time: 0, shieldOnly, absorbed, fullPose: !shieldOnly };
    this.update(0, player, weapon, combat);
  }

  update(dt: number, player: PlaceholderPlayer, weapon: WeaponMount, combat: CombatController) {
    const impact = this.impact;
    if (!impact) return;
    this.recovery?.setVisible(false);
    const g = this.sparks.clear();
    impact.time += dt;
    const { aim, time, shieldOnly } = impact;
    const pose = hitPose(aim, time);
    player.sprite.clearTint();
    if (!pose || (shieldOnly && time >= 0.2)) {
      this.impact = undefined;
      return;
    }

    // 恢复控制后，新出招直接接管。待机和跑步则在收势末段混合姿势及握点。
    if (!combat.stunned && combat.state !== "idle") impact.fullPose = false;
    if (impact.fullPose) {
      const blend = pose.recovery;
      const sprite = player.sprite;
      const target = player.weaponGrip;
      const restAngle = weapon.sprite.rotation;
      if (blend > 0) {
        const overlay = this.recovery ??= sprite.scene.add.image(0, 0, sprite.texture.key).setDepth(2.1);
        overlay.setTexture(sprite.texture.key, sprite.frame.name).setOrigin(sprite.originX, sprite.originY)
          .setFlipX(sprite.flipX).setScale(sprite.scaleX, sprite.scaleY).setPosition(sprite.x, sprite.y)
          .setAlpha(blend).setVisible(true);
        sprite.setAlpha(1 - blend);
      }
      player.showHit(pose);
      const sign = aim.x < 0 ? -1 : 1;
      const angle = Math.atan2(aim.y, aim.x) + sign * (0.28 + 0.66 * pose.weight);
      const delta = Math.atan2(Math.sin(restAngle - angle), Math.cos(restAngle - angle));
      const grip = player.weaponGrip;
      const hand = target && grip ? {
        x: grip.x + (target.x - grip.x) * blend,
        y: grip.y + (target.y - grip.y) * blend,
      } : grip;
      weapon.update(player.position, blend < 0.5 ? aim : combat.facing, hand);
      weapon.sprite.setVisible(true).setRotation(angle + delta * blend);
    }
    if (time < 0.075) player.sprite.setTint(shieldOnly ? 0x89f6ff : 0xff9595);
    const p = time / 0.19;
    if (p >= 1) return;
    const x = player.position.x + aim.x * 15, y = player.position.y - 39 + aim.y * 15;
    const color = shieldOnly ? 0x5ceaff : 0xff525a;
    const fade = 1 - p;
    const radius = Math.sqrt(p) * 29;
    g.fillStyle(color, 0.42 * fade).fillCircle(x, y, 17 * (1 - p));
    if (impact.absorbed) {
      g.lineStyle(3, 0x48bcff, fade).strokeCircle(player.position.x, player.position.y - 36, 37 + radius * 0.4)
        .lineStyle(1.5, 0xb9fbff, fade).strokeCircle(player.position.x, player.position.y - 36, 27 + radius * 0.5);
    }
    for (let i = 0; i < 8; i++) {
      const angle = Math.atan2(aim.y, aim.x) + i * Math.PI / 4;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const r = radius * (i % 2 ? 0.66 : 1);
      const end = r + (1 - p) * (i % 2 ? 8 : 17);
      g.lineStyle(4, color, fade).lineBetween(x + dx * r, y + dy * r, x + dx * end, y + dy * end)
        .lineStyle(1.5, 0xfff9e6, 1 - p).lineBetween(x + dx * r, y + dy * r, x + dx * end, y + dy * end);
    }
  }
}
