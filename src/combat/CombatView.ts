import { AudioManager } from "../core/AudioManager";
import { sounds } from "../core/assets";
import { CombatCues, cueVolumes } from "./CombatCues";
import type { Hit } from "./DamageResolver";
import { HitStop } from "./HitStop";
import type Phaser from "phaser";
import { rankText, linked } from "../config/resonance";
import { skillName, type Skill, skillIds } from "../config/build";
import type { CombatController } from "./CombatController";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { hitDirection } from "../player/HitReaction";
import type { InputSnapshot, Point } from "../core/contracts";
import type { WeaponMount } from "../weapons/WeaponMount";
import { CombatFeedback } from "./CombatFeedback";

export class CombatView {
  trainingPage = 0;
  private readonly audio: AudioManager;
  private readonly cues: CombatCues;
  readonly hitStop = new HitStop();
  readonly feedback: CombatFeedback;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly build: Phaser.GameObjects.Text;
  private readonly status: Phaser.GameObjects.Text;
  private readonly slots: Phaser.GameObjects.Text[];
  constructor(
    scene: Phaser.Scene,
    public combat: CombatController,
    private training = false,
    private readonly hudY = training ? 617 : 630,
  ) {
    this.audio = new AudioManager(scene);
    this.cues = new CombatCues(cue => {
      this.audio.play(cue === "woodHit" ? sounds.woodHit : `combat-${cue}`, cueVolumes[cue]);
    });
    scene.events.once("shutdown", () => this.silence());
    this.hitStop.bind(scene);
    this.feedback = new CombatFeedback(scene);
    this.bars = scene.add.graphics().setDepth(13).setScrollFactor(0);
    const hud = (x: number) =>
      scene.add
        .text(x, hudY, "", {
          fontSize: "14px",
          fontFamily: "Microsoft YaHei",
          backgroundColor: "#10283b",
          color: "#b1faff",
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(12);
    this.slots = [hud(477), hud(695)];
    this.status = hud(940);
    this.build = hud(training ? 191 : 185);
  }
  silence() {
    this.audio.destroy();
  }

  confirmHit(hit: Hit, position?: Point) {
    if (hit.kind === "enemy" || !position || hit.applied <= 0) return;
    this.cues.contact(hit, this.training);
    this.hitStop.request(hit);
    this.feedback.impacts.add(hit, position, this.combat.facing);
  }

  evadeContact(player: PlaceholderPlayer, source: Point) {
    const result = this.combat.evadeContact(player.position);
    if (result === "counter") this.cues.counter();
    if (result === "perfect") {
      this.hitStop.perfectDodge();
      this.cues.perfectDodge();
      this.feedback.startPerfect(this.combat, player, source);
    }
    return result;
  }

  receiveHit(source: Point, player: PlaceholderPlayer, weapon: WeaponMount, hit: Hit) {
    this.cues.received(hit);
    const shieldOnly = hit.applied === 0;
    const aim = hitDirection(player.position, source, this.combat.facing);
    if (!shieldOnly) {
      if (!this.combat.stagger(aim)) return;
      player.knockBack(aim);
      this.feedback.cancelSwing();
    }
    this.feedback.playerImpact.start(aim, player, weapon, this.combat, shieldOnly, hit.absorbed > 0);
  }

  render(player: PlaceholderPlayer, weapon: WeaponMount, input: InputSnapshot, dt = 0) {
    const c = this.combat;
    this.cues.update(c, dt);
    const { attack, facing, run, skills: controller, dodgeDirection: dodge } = c;
    const motion = controller.movement;
    if (!c.stunned) player.move(input, dodge ?? facing, dodge, !!attack, run.stats.value.speed, motion);
    this.feedback.update(dt, c, player, weapon);
    const boost = run.stats.remaining("boost");
    const snapshot = controller.snapshot;
    this.bars.clear();
    snapshot.forEach((s, i) => {
      const x = this.slots[i].x - 102;
      const y = this.hudY + 12;
      this.bars.fillStyle(0x31516a).fillRect(x, y, 204, 3);
      if (s) this.bars.fillStyle(s.remaining && !s.charges ? 0x57bdd4 : 0x6bf2ce).fillRect(x, y, 204 * (1 - s.progress), 3);
    });
    const slots = snapshot.map(
      (s, i) =>
        (i ? "E  " : "Q  ") +
        (s
          ? skillName(s) + " Lv." + s.level +
            (s.charges !== undefined ? " ×" + s.charges : "") +
            (s.remaining
              ? (s.charges ? "  充能 " : "  ") + s.remaining.toFixed(1) + "s"
              : c.state === "idle" || c.canCancel || controller.recovery || !!c.dodgeDirection
                ? "  就绪"
                : "  锁定")
          : "空槽"),
    );
    this.slots.forEach((label, i) => {
      label.setText(slots[i]).setScale(Math.min(1, 213 / label.width));
    });
    const { ranks } = run;
    const { charges, remaining, notice, noticeTime } = controller.resonance;
    const combo = linked(ranks,"rush") ? "闪袭 → 下劈" : "闪袭 → 上挑";
    const info = noticeTime > 0 ? notice : c.flashing ? combo
      : c.dodgeDirection ? (c.bufferedAction === "attack" ? "闪袭已蓄势" : "左键接闪袭")
      : charges ? "引星 ×" + charges + "  " + remaining.toFixed(1) + "s" : "";
    const build = [rankText(ranks), info].filter(Boolean).join("   /   ");
    this.build.setVisible(!!build).setText(build).setColor(info ? "#fff1aa" : "#b1faff")
      .setScale(Math.min(1, 305 / this.build.width));
    const shield = "盾 " + run.shield + (run.shieldRemaining > 0 ? " · " + run.shieldRemaining.toFixed(1) + "s" : "");
    this.status.setText(
      [
        this.training ? (this.trainingPage ? "Ⅱ 盾 / 引力 / 反击 / 落雷" : "Ⅰ 突进 / 回旋 / 月牙 / 超载")
          : shield + "    金币 " + run.gold,
        this.training && run.shield ? shield : "",
        boost ? "超载 " + boost.toFixed(1) + "s" : "",
      ]
        .filter(Boolean)
        .join("    "),
    ).setScale(Math.min(1, 260 / this.status.width));
  }
  trainingSkill(index: number, slot: number) {
    const id: Skill = skillIds[index];
    const run = this.combat.run;
    if (!this.training || !id || this.combat.state !== "idle") return;
    if (run.slots[1 - slot]?.id === id) {
      run.slots.reverse();
      return;
    }
    this.combat.skills.resetTraining();
    const current = run.slots[slot];
    if (current?.id !== id || current.mutation === "b") {
      run.slots[slot] = { id, level: 1, total: 0, remaining: 0 };
    } else if (current.level < 3) current.level = current.level === 1 ? 2 : 3;
    else current.mutation = current.mutation ? "b" : "a";
  }
}
