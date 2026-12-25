import { PlayerImpact } from "./PlayerImpact";
import { SkillEffects } from "./SkillEffects";
import { skillPose } from "../player/SkillPose";
import { TipTrail } from "./SwordTrail";
import type Phaser from "phaser";
import { combatConfig } from "../config/combat";
import type { Point } from "../core/contracts";
import { attackPose } from "../player/AttackPose";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import type { WeaponMount } from "../weapons/WeaponMount";
import type { CombatController } from "./CombatController";

const colors = [0x69edff, 0x9e9aff, 0xffbf62];

export class CombatFeedback {
  readonly playerImpact: PlayerImpact;
  private readonly effects: SkillEffects;
  private readonly tipTrail = new TipTrail();
  private readonly trail: Phaser.GameObjects.Graphics;
  private readonly impact: Phaser.GameObjects.Graphics;
  private readonly damage: Phaser.GameObjects.Text;
  private hitTime = 0;
  private heavy = false;

  constructor(scene: Phaser.Scene) {
    this.effects = new SkillEffects(scene);
    this.playerImpact = new PlayerImpact(scene);
    this.trail = scene.add.graphics().setDepth(4);
    this.impact = scene.add.graphics().setDepth(5);
    this.damage = scene.add.text(0, 0, "", {
      fontFamily: "Consolas, monospace", fontStyle: "bold", fontSize: "26px",
      stroke: "#101927", strokeThickness: 4,
    }).setOrigin(0.5).setDepth(6);
  }

  hit(point: Point, amount: number, heavy: boolean): void {
    this.hitTime = 0;
    this.heavy = heavy;
    this.impact.setPosition(point.x, point.y - 12);
    this.damage.setPosition(point.x + 46, point.y - 30).setText(`−${amount}`)
      .setColor(heavy ? "#ffce78" : "#d6fbff").setScale(heavy ? 1.3 : 1).setAlpha(1);
  }

  cancelSwing(): void {
    this.tipTrail.reset();
    this.trail.clear();
    this.effects.clearTrails();
  }

  reset(): void {
    this.cancelSwing();
    this.clearImpact();
  }

  private clearImpact(): void {
    this.impact.clear();
    this.damage.setText("");
  }

  private updateImpact(dt: number): void {
    if (!this.damage.text) return;
    this.hitTime += dt;
    const t = this.hitTime / 0.55;
    this.damage.setY(this.impact.y - 18 - 58 * t).setAlpha(Math.min(1, 2 - 2 * t));
    const g = this.impact.clear();
    if (t >= 1) return this.clearImpact();
    if (t > 0.55) return;
    const color = this.heavy ? colors[2] : colors[0];
    const r = (this.heavy ? 85 : 48) * Math.sqrt(t * 2);
    g.lineStyle(2, color, 1 - t * 1.8);
    if (this.heavy) g.strokeCircle(0, 0, r);
    for (let i = 0; i < 10; i++) {
      const x = Math.cos(i * Math.PI / 5) * r;
      const y = Math.sin(i * Math.PI / 5) * r;
      const length = i % 2 ? 0.75 : 1.1;
      g.lineBetween(x * 0.55, y * 0.55, x * length, y * length);
    }
  }

  update(dt: number, combat: CombatController, player: PlaceholderPlayer, weapon: WeaponMount): void {
    this.updateImpact(dt);
    const { attack, elapsed, facing, comboIndex } = combat;
    const pose = attack && attackPose(comboIndex, elapsed, attack.activeStart, attack.activeEnd, attack.totalDuration, facing);
    const dodgeProgress = combat.dodgeDirection ? elapsed / combatConfig.dodgeDuration : undefined;
    const age = this.effects.advance(dt, combat);
    const motion = skillPose(combat.skills.cast, combat.skills.lastAim, age, player.character);
    const blade = motion?.blade ?? facing;
    player.syncVisual(blade, motion?.pose ?? pose, dodgeProgress);
    if ((comboIndex === 1 && pose?.column === 1) || (motion?.pose.dash && motion.pose.column === 1)) {
      player.alignThrust(blade);
    }
    weapon.sprite.setVisible(dodgeProgress === undefined);
    weapon.update(player.position, blade, player.weaponGrip, pose);
    this.effects.render(dt, combat, player, weapon);
    const g = this.trail.clear();
    player.sprite.setAlpha(combat.isInvulnerable ? 0.81 + 0.12 * Math.cos(elapsed * 60)
      : 1);
    this.playerImpact.update(dt, player, weapon, combat);
    if (!attack) return this.tipTrail.reset();

    const progress = Math.min(1, Math.max(0, (elapsed - attack.activeStart) / (attack.activeEnd - attack.activeStart)));
    const recovery = Math.max(0, (elapsed - attack.activeEnd) / (attack.totalDuration - attack.activeEnd || 1));
    const windup = Math.min(1, elapsed / (attack.activeStart || 1));
    this.tipTrail.render(g, weapon.tip, facing, comboIndex, windup, progress, recovery);
  }
}
