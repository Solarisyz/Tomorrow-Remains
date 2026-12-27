import type { TrainingMeter } from "../combat/TrainingMeter";
import { skills } from "../config/build";
import { drawSkillRange } from "./SkillRange";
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

  get visible() { return this.graphics.visible; }

  toggle(): void {
    const visible = !this.graphics.visible;
    this.graphics.setVisible(visible);
    this.range.setVisible(visible);
    this.text.setVisible(visible);
    this.nextReadout = 0;
  }

  private drawRange(combat: CombatController, origin: Point, target: CombatTarget): string {
    const g = this.range.clear();
    const { rangeAttack: attack, attackPhase, facing } = combat;
    if (!attack) return combat.skills.cast ? "技能中" : "闪避中";
    const active = attackPhase === "active";
    const color = active ? 0x52ff98 : attackPhase === "startup" ? 0xffbf57
      : attackPhase === "preview" ? 0x74caff : 0x9aaabd;
    const { length, width, centerOffset } = attack.hitbox;
    const start = centerOffset - length / 2;
    g.setPosition(origin.x, origin.y).setRotation(Math.atan2(facing.y, facing.x));
    g.lineStyle(active ? 3 : 1.5, color, 0.95).fillStyle(color, active ? 0.22 : 0.07);
    g.fillRect(start, -width / 2, length, width).strokeRect(start, -width / 2, length, width);
    g.lineStyle(1, color, 0.6).lineBetween(start, 0, start + length, 0).fillStyle(color).fillCircle(centerOffset, 0, 3);
    const inside = inAttack(origin, facing, target.position, attack, target.meleeRadius);
    this.graphics.lineStyle(2, inside ? color : 0xff8080).strokeCircle(target.position.x, target.position.y, target.meleeRadius ?? 6);
    const size = `${length} × ${width} px`;
    return `${attack.displayName}  ${size}\n判定  ${phaseNames[attackPhase]} · 木桩${inside ? "在范围内" : "在范围外"}`;
  }

  update(
    time: number,
    fps: number,
    position: Point,
    bounds: Phaser.Geom.Rectangle,
    bodies: readonly (Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody)[],
    combat: CombatController, target: CombatTarget, meter: TrainingMeter, rollMode: string, hit?: { damage: number; name: string },
  ): void {
    if (!this.graphics.visible) return;
    this.graphics.clear().lineStyle(1, 0x83e6cd, 0.95).strokeRectShape(bounds);
    for (const body of bodies) {
      this.graphics.strokeRect(body.x, body.y, body.width, body.height);
    }
    const controller = combat.skills;
    const areas = controller.damageAreas;
    const rows: string[] = [];
    if (combat.attack || (!areas.length && !controller.cast)) {
      rows.push(this.drawRange(combat, position, target));
    } else this.range.clear();
    // 逐个绘制判定，重复的多发剑气在读数中合并，保留各自的命中提示。
    const labels = new Map<string, number>();
    for (const area of areas) {
      const inside = area.covered.includes(target.id);
      const label = drawSkillRange(this.graphics, area) + (inside ? " · 木桩在内" : " · 木桩在外");
      labels.set(label, (labels.get(label) ?? 0) + 1);
    }
    for (const [label, count] of labels) rows.push(label + (count > 1 ? " ×" + count : ""));
    if (areas.some(area => area.id === "wave")) rows.push("绿线 地面判定  /  金线 剑气高度");
    if (areas.length) {
      const covered = areas.some(area => area.covered.includes(target.id));
      this.graphics.lineStyle(2, covered ? 0x51ff91 : 0xff8080).strokeCircle(target.position.x, target.position.y, 7);
    }
    const cast = controller.cast;
    if (cast && !areas.some(area => area.id === cast.id)) {
      const spec = skills[cast.id];
      const phase = cast.time < spec.timing[0] ? "前摇" : controller.recovery ? "后摇" : "已释放";
      rows.push(spec.name + " · " + phase);
    }
    if (combat.run.shield) rows.push("护盾 " + combat.run.shield);
    if (controller.zones.field) rows.push("领域易伤 " + controller.zones.field.remaining.toFixed(1) + " s");
    const boost = combat.run.stats.remaining("boost");
    if (boost > 0) {
      const { haste, normal } = skills.boost.add;
      rows.push(`超载 ${boost.toFixed(1)} s · 无独立判定`,
        `攻速 +${haste * 100}% · 普攻伤害 +${normal * 100}%`);
    }
    const range = rows.join("\n");
    // 靠近右侧时将面板移到另一侧，避免遮住角色与剑气。
    if (position.x > 830 && this.text.originX !== 0) this.text.setOrigin(0, 0).setX(70);
    else if (position.x < 450 && this.text.originX !== 1) this.text.setOrigin(1, 0).setX(1210);
    if (time >= this.nextReadout || this.lastRange !== range) {
      this.lastRange = range;
      const hp = target.health;
      const { state, comboIndex, elapsed, attack, bufferRemaining } = combat;
      this.text.setText([
        `FPS ${fps.toFixed(1)}    X ${position.x.toFixed(0)}  Y ${position.y.toFixed(0)}`,
        `状态  ${state.toUpperCase()}`,
        `连段  ${comboIndex}  ·  ${attack?.displayName ?? "—"}`,
        range,
        cast ? `施法时间  ${cast.time.toFixed(2)} s` : `攻击时间  ${attack ? elapsed.toFixed(2) : "0.00"} s`,
        `缓存  ${combat.bufferedAction ?? (bufferRemaining ? bufferRemaining.toFixed(2) + " s" : "空")}`,
        `闪避取消  ${(combat.canCancel || controller.recovery) ? "可用" : "锁定"}`,
        `闪避时间  ${combat.dodgeDirection ? elapsed.toFixed(2) : "0.00"} s`,
        `无敌  ${combat.perfectProgress !== undefined ? "完美闪避" : combat.isInvulnerable ? "是" : "否"}  ·  H 闪避练习`,
        `木桩  ${hp.current} / ${hp.max}`,
        `上次命中  ${hit?.name ?? "—"}  ${hit?.damage ?? 0}`,
        `累计 ${meter.total}  ·  命中 ${meter.hits}  ·  暴击 ${meter.critical}  (${rollMode})`,
        `普攻 ${meter.normal}  技能 ${meter.skill}  共鸣 ${meter.echo}`,
        `近 5 秒 DPS  ${meter.dps.toFixed(1)}   峰值 ${meter.peak.toFixed(1)}`,
        ...(meter.previous ? [`上轮伤害 ${meter.previous.total}  峰值 ${meter.previous.peak.toFixed(1)}`] : []),
      ]);
      this.text.setScale(Math.min(1, 470 / this.text.height));
      this.nextReadout = time + 33;
    }
  }
}
