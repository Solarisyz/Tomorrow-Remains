import { HitStop } from "./HitStop";
import type Phaser from "phaser";
import { skills, type Skill, skillIds } from "../config/build";
import type { CombatController } from "./CombatController";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { hitDirection } from "../player/HitReaction";
import type { InputSnapshot, Point } from "../core/contracts";
import type { WeaponMount } from "../weapons/WeaponMount";
import { CombatFeedback } from "./CombatFeedback";

export class CombatView {
  readonly hitStop = new HitStop();
  readonly feedback: CombatFeedback;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly slots: Phaser.GameObjects.Text[];
  constructor(
    scene: Phaser.Scene,
    public combat: CombatController,
    private training = false,
    private readonly hudY = training ? 617 : 630,
  ) {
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
  }
  receiveHit(source: Point, player: PlaceholderPlayer, weapon: WeaponMount, shieldOnly: boolean) {
    const aim = hitDirection(player.position, source, this.combat.facing);
    if (!shieldOnly) {
      if (!this.combat.stagger(aim)) return;
      player.knockBack(aim);
      this.feedback.cancelSwing();
    }
    this.feedback.playerImpact.start(aim, player, weapon, this.combat, shieldOnly);
  }

  render(player: PlaceholderPlayer, weapon: WeaponMount, input: InputSnapshot, dt = 0) {
    const c = this.combat;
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
      if (s) this.bars.fillStyle(s.remaining ? 0x57bdd4 : 0x6bf2ce).fillRect(x, y, 204 * (1 - s.progress), 3);
    });
    const slots = snapshot.map(
      (s, i) =>
        (i ? "E  " : "Q  ") +
        (s
          ? skills[s.id].name +
            " Lv." +
            s.level +
            (s.remaining
              ? "  " + s.remaining.toFixed(1) + "s"
              : c.state === "idle" || c.canCancel
                ? "  就绪"
                : "  锁定")
          : "空槽"),
    );
    this.slots.forEach((label, i) => label.setText(slots[i]));
    this.status.setText(
      [
        this.training ? "1–4 换 Q · 5–8 换 E" : "盾 " + run.shield + "    金币 " + run.gold,
        boost ? "超载 " + boost.toFixed(1) + "s" : "",
      ]
        .filter(Boolean)
        .join("    "),
    );
  }
  trainingSkill(index: number, slot: number) {
    const id: Skill = skillIds[index];
    const run = this.combat.run;
    if (!this.training || !id || this.combat.state !== "idle") return;
    if (run.slots[1 - slot]?.id === id) run.slots.reverse();
    else run.slots[slot] = { id, level: run.slots[slot]?.id === id ? 2 : 1, total: 0, remaining: 0 };
  }
}
