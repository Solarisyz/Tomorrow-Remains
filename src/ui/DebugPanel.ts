import type Phaser from "phaser";
import type { CombatController } from "../combat/CombatController";
import { inAttack } from "../combat/AttackResolver";
import type { CombatTarget } from "../combat/CombatTypes";
import type { Point } from "../core/contracts";

const phaseNames = { preview: "预览", startup: "前摇", active: "生效", recovery: "后摇", dodge: "闪避" };

export class DebugPanel {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly range: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private nextReadout = 0;
  private lastRange = "";

  constructor(scene: Phaser.Scene) {
    this.range = scene.add.graphics().setDepth(7).setVisible(false);
    this.graphics = scene.add.graphics().setDepth(8).setVisible(false);
    this.text = scene.add.text(1210, 130, "", {
      fontFamily: "Consolas, Microsoft YaHei, monospace",
      fontSize: "15px",
      color: "#b9f4e8",
      backgroundColor: "#101927",
      padding: { x: 10, y: 8 },
      align: "right",
    }).setOrigin(1, 0).setDepth(9).setVisible(false);
  }

  toggle(): void {
    const visible = !this.graphics.visible;
    this.graphics.setVisible(visible);
    this.range.setVisible(visible);
    this.text.setVisible(visible);
    this.nextReadout = 0;
  }

  private drawRange(combat: CombatController, origin: Point, target: Point): string {
    const g = this.range.clear();
    const { rangeAttack: attack, attackPhase, facing } = combat;
    if (!attack) return "闪避中";
    const active = attackPhase === "active";
    const color = active ? 0x52ff98 : attackPhase === "startup" ? 0xffbf57
      : attackPhase === "preview" ? 0x74caff : 0x9aaabd;
    const { length, width, centerOffset } = attack.hitbox;
    const start = centerOffset - length / 2;
    g.setPosition(origin.x, origin.y).setRotation(Math.atan2(facing.y, facing.x));
    g.lineStyle(active ? 3 : 1.5, color, 0.95).fillStyle(color, active ? 0.22 : 0.07);
    g.fillRect(start, -width / 2, length, width).strokeRect(start, -width / 2, length, width);
    g.lineStyle(1, color, 0.6).lineBetween(start, 0, start + length, 0).fillStyle(color).fillCircle(centerOffset, 0, 3);
    const inside = inAttack(origin, facing, target, attack);
    this.graphics.lineStyle(2, inside ? color : 0xff8080).strokeCircle(target.x, target.y, 6);
    const size = `${length} × ${width} px`;
    return `${attack.displayName}  ${size}\n判定  ${phaseNames[attackPhase]} · 木桩${inside ? "在范围内" : "在范围外"}`;
  }

  update(
    time: number,
    fps: number,
    position: Point,
    bounds: Phaser.Geom.Rectangle,
    bodies: readonly (Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody)[],
    combat: CombatController, target: CombatTarget, hit?: { damage: number; name: string },
  ): void {
    if (!this.graphics.visible) return;
    this.graphics.clear().lineStyle(1, 0x83e6cd, 0.95).strokeRectShape(bounds);
    for (const body of bodies) {
      this.graphics.strokeRect(body.x, body.y, body.width, body.height);
    }
    const range = this.drawRange(combat, position, target.position);
    if (time >= this.nextReadout || this.lastRange !== range) {
      this.lastRange = range;
      const hp = target.health;
      const { state, comboIndex, elapsed, attack, bufferRemaining } = combat;
      this.text.setText([
        `FPS ${fps.toFixed(1)}    X ${position.x.toFixed(0)}  Y ${position.y.toFixed(0)}`,
        `状态  ${state.toUpperCase()}`,
        `连段  ${comboIndex}  ·  ${attack?.displayName ?? "—"}`,
        range,
        `攻击时间  ${attack ? elapsed.toFixed(2) : "0.00"} s`,
        `缓存  ${bufferRemaining ? bufferRemaining.toFixed(2) + " s" : "空"}`,
        `闪避取消  ${combat.canCancel ? "可用" : "锁定"}`,
        `闪避时间  ${combat.dodgeDirection ? elapsed.toFixed(2) : "0.00"} s`,
        `无敌  ${combat.isInvulnerable ? "是" : "否"}`,
        `木桩  ${hp.current} / ${hp.max}`,
        `上次命中  ${hit?.name ?? "—"}  ${hit?.damage ?? 0}`,
      ]);
      this.nextReadout = time + 33;
    }
  }
}
