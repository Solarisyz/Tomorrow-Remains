import type Phaser from "phaser";
import { combatConfig } from "../config/combat";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import type { CombatView } from "./CombatView";

// 训练专用锁定圈。只模拟一次接触，永远不提交伤害。
export class DodgePractice {
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly note: Phaser.GameObjects.Text;
  private remaining = 0;
  private resultTime = 0;

  constructor(scene: Phaser.Scene) {
    this.rings = scene.add.graphics().setDepth(4);
    this.note = scene.add.text(0, 0, "", {
      fontFamily: "Microsoft YaHei, sans-serif", fontSize: "16px",
      color: "#ffe6b2", stroke: "#301622", strokeThickness: 4,
    }).setDepth(6).setOrigin(0.5).setVisible(false);
  }

  start() {
    if (this.remaining > 0) return;
    this.remaining = combatConfig.perfectDodge.practiceDelay;
    this.note.setVisible(true).setText("双圈重合前闪避或反击");
  }

  reset() {
    this.remaining = this.resultTime = 0;
    this.rings.clear();
    this.note.setVisible(false);
  }

  update(dt: number, player: PlaceholderPlayer, view: CombatView) {
    if (!this.note.visible) return;
    const { x, y } = player.position;
    this.note.setPosition(x, y - 106);
    if (this.remaining <= 0) {
      this.resultTime -= dt;
      if (this.resultTime <= 0) this.reset();
      return;
    }
    this.remaining -= dt;
    const g = this.rings.clear();
    if (this.remaining > 1e-9) {
      const radius = 32 + 62 * this.remaining / combatConfig.perfectDodge.practiceDelay;
      g.lineStyle(2, 0xff6556, 0.95).strokeCircle(x, y - 32, 32)
        .lineStyle(3, 0xffd47c, 1).strokeCircle(x, y - 32, radius);
      return;
    }
    this.remaining = 0;
    const result = view.evadeContact(player, { x: x + 32, y });
    if (result === "perfect") return this.reset();
    if (result === "exposed" && view.combat.run.shield > 0) {
      view.combat.run.shield = 0;
      view.combat.skills.shieldBroken(player.position);
      this.note.setText("护盾破裂");
    } else this.note.setText(result === "counter" ? "反击成功" : result === "immune" ? "普通免伤" : "未避开");
    this.resultTime = 0.55;
  }
}
