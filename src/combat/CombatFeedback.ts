import type { Point } from "../core/contracts";
import { PerfectDodgeEffect } from "./PerfectDodgeEffect";
import { HitEffects } from "./HitEffects";
import { PlayerImpact } from "./PlayerImpact";
import { SkillEffects } from "./SkillEffects";
import { skillPose } from "../player/SkillPose";
import { TipTrail } from "./SwordTrail";
import type Phaser from "phaser";
import { combatConfig } from "../config/combat";
import { flashThrust } from "../weapons/longswordAttacks";
import { attackPose, flashPose, fromFlash } from "../player/AttackPose";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import type { WeaponMount } from "../weapons/WeaponMount";
import type { CombatController } from "./CombatController";

export class CombatFeedback {
  readonly playerImpact: PlayerImpact;
  private readonly perfect: PerfectDodgeEffect;
  private readonly effects: SkillEffects;
  private readonly tipTrail = new TipTrail();
  private readonly trail: Phaser.GameObjects.Graphics;
  readonly impacts: HitEffects;

  constructor(scene: Phaser.Scene) {
    this.effects = new SkillEffects(scene);
    this.perfect = new PerfectDodgeEffect(scene);
    this.playerImpact = new PlayerImpact(scene);
    this.trail = scene.add.graphics().setDepth(4);
    this.impacts = new HitEffects(scene);
  }

  startPerfect(combat: CombatController, player: PlaceholderPlayer, source: Point) {
    // 接触发生于本帧常规渲染之后，顿帧前立刻显示压身姿势和来向闪光。
    player.syncVisual(combat.facing, undefined, combat.elapsed / combatConfig.dodgeDuration, 0);
    this.perfect.start(player, source);
  }

  cancelSwing(): void {
    this.tipTrail.reset();
    this.trail.clear();
    this.effects.clearTrails();
    this.perfect.reset();
  }

  reset(): void {
    this.cancelSwing();
    this.impacts.reset();
  }

  update(dt: number, combat: CombatController, player: PlaceholderPlayer, weapon: WeaponMount): void {
    this.impacts.update(dt);
    const { attack, elapsed, facing, comboIndex } = combat;
    let pose = attack && (combat.flashing
      ? flashPose(elapsed, attack.activeStart, attack.activeEnd, attack.totalDuration)
      : attackPose(comboIndex, elapsed, attack.activeStart, attack.activeEnd, attack.totalDuration, facing));
    if (attack && pose && combat.flashExit !== undefined && elapsed < attack.activeStart) {
      const { activeStart, activeEnd, totalDuration } = flashThrust;
      const last = flashPose(combat.flashExit, activeStart, activeEnd, totalDuration);
      if (last) pose = fromFlash(last, pose, elapsed / attack.activeStart, facing);
    }
    const dodgeProgress = combat.dodgeDirection ? elapsed / combatConfig.dodgeDuration : undefined;
    const age = this.effects.advance(dt, combat);
    const motion = skillPose(combat.skills.cast, combat.skills.lastAim, age, player.character);
    const blade = motion?.blade ?? facing;
    player.syncVisual(blade, motion?.pose ?? pose, dodgeProgress, combat.perfectProgress);
    if (((comboIndex === 1 || pose?.dash) && pose?.column === 1) || (motion?.pose.dash && motion.pose.column === 1)) {
      player.alignThrust(blade);
    }
    weapon.sprite.setVisible(dodgeProgress === undefined);
    weapon.update(player.position, blade, player.weaponGrip, pose);
    this.effects.render(dt, combat, player, weapon);
    const g = this.trail.clear();
    player.sprite.setAlpha(combat.isInvulnerable ? 0.81 + 0.12 * Math.cos(elapsed * 60)
      : 1);
    this.playerImpact.update(dt, player, weapon, combat);
    this.perfect.update(player, combat.perfectProgress);
    if (!attack) return this.tipTrail.reset();

    const progress = Math.min(1, Math.max(0, (elapsed - attack.activeStart) / (attack.activeEnd - attack.activeStart)));
    const recovery = Math.max(0, (elapsed - attack.activeEnd) / (attack.totalDuration - attack.activeEnd || 1));
    const windup = Math.min(1, elapsed / (attack.activeStart || 1));
    this.tipTrail.render(g, weapon.tip, facing, comboIndex, windup, progress, recovery);
    if (combat.flashing) {
      // 追光紧贴剑尖，长尾向后收束。向上刺时光带随剑放到人物背面。
      g.setDepth(weapon.sprite.depth < 2 ? 1.8 : 4);
      const fade = Math.min(1, progress * 5) * Math.max(0, 1 - recovery * 2.8);
      for (const side of [-1, 1]) {
        const tip = Math.min(1, progress * 2.5) * 28;
        const y = side * (9 + 11 * progress);
        g.fillStyle(0x53ffd9, 0.42 * fade).fillTriangle(tip, 0, -120, y, -45, y * 0.22);
        g.lineStyle(1.6, 0xe2fff1, fade).lineBetween(-95, y, tip, 0);
      }
    }
  }
}
