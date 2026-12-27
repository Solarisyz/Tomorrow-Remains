import type Phaser from "phaser";
import type { Point } from "../core/contracts";
import { reactionNames } from "../config/resonance";
import type { Hit } from "./DamageResolver";

type Pen = Phaser.GameObjects.Graphics;
type Contact = Pick<Hit, "kind" | "segment" | "critical" | "guarded" | "absorbed" | "defeated">;

export function impactStyle(hit: Contact, facing: Point) {
  const stage = hit.kind === "normal" ? hit.segment : 0;
  const shield = !!hit.guarded || hit.absorbed > 0;
  const color = shield ? 0x48bcff : hit.critical ? 0xffc02f
    : stage === 3 ? 0xff9847 : stage === 2 ? 0xafa0ff : 0x9cefff;
  // 上挑始终向屏幕上方收剑，横向偏移沿实际锁定方向。
  const angle = stage === 2 ? Math.atan2(-1, facing.x * 0.64) : Math.atan2(facing.y, facing.x);
  return { stage, shield, color, angle, critical: hit.critical, kill: hit.defeated };
}

type Impact = ReturnType<typeof impactStyle> & Point & {
  age: number;
  lane: number;
  label: Phaser.GameObjects.Text;
};

const lifetime = 0.55;
const tau = Math.PI * 2;

// 尖头刀光。白色刃芯和外侧色带共用同一条轴线。
function streak(g: Pen, x: number, y: number, angle: number, length: number, width: number, color: number, alpha: number) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const tx = x + dx * length, ty = y + dy * length;
  g.fillStyle(color, alpha).fillTriangle(x - dy * width, y + dx * width, x + dy * width, y - dx * width, tx, ty);
  g.lineStyle(1.2, 0xffffff, alpha).lineBetween(x, y, tx, ty);
}

function flash(g: Pen, hit: Impact) {
  const { x, color, angle, age, critical, shield, stage } = hit;
  const y = hit.y - 18;
  const t = age / (stage === 2 ? 0.24 : 0.17);
  if (t >= 1) return;
  const fade = 1 - t;
  const distance = Math.sqrt(t);
  const radius = (critical ? 22 : 14) * fade;
  g.fillStyle(color, fade * 0.36).fillCircle(x, y, radius * 1.4);
  g.fillStyle(0xffffff, fade).fillCircle(x, y, radius * 0.55);
  for (let i = 0; i < 9; i++) {
    const a = angle + i * tau / 9;
    const r = (9 + (i * 13 % 25)) * distance;
    streak(g, x + Math.cos(a) * r, y + Math.sin(a) * r, a,
      (i % 2 ? 11 : 21) * fade, 2.6 * fade, color, fade);
  }
  if (stage === 2) {
    for (const side of [-1, 0, 1]) {
      const a = angle + side * 0.31;
      const offset = 58 * distance - 28;
      const sx = x + Math.cos(a) * offset + 9 * side;
      const sy = y + Math.sin(a) * offset;
      const length = (side ? 54 : 82) * fade;
      streak(g, sx, sy, a, length, side ? 5 : 8, color, fade);
      streak(g, sx, sy, a + Math.PI, length * 0.37, side ? 4 : 7, color, fade * 0.8);
    }
  }
  if (critical) {
    for (let i = 0; i < 4; i++) {
      streak(g, x, y, i * Math.PI / 2 + 0.18, (i % 2 ? 35 : 53) * fade, 5 * fade, 0xffcb37, fade);
    }
  }
  if (shield) {
    g.lineStyle(4 * fade, 0x389aff, fade).strokeCircle(x, y, 13 + 24 * distance)
      .lineStyle(2, 0xb9fbff, fade).strokeCircle(x, y, 7 + 22 * distance);
  }
}

function slam(ground: Pen, g: Pen, hit: Impact) {
  const { x, y, color } = hit;
  const t = hit.age / 0.31;
  if (t >= 1) return;
  const spread = 1 - (1 - t) ** 3;
  const r = 10 + 69 * spread;
  ground.lineStyle(5 * (1 - t), color, 1 - t).strokeEllipse(x, y, r * 2, r * 0.64)
    .lineStyle(1.5, 0xfff9db, 1 - t).strokeEllipse(x, y, r * 1.75, r * 0.56);
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12;
    const dx = Math.cos(a), dy = Math.sin(a);
    const px = x + dx * r * (0.5 + i % 4 * 0.14);
    const py = y + dy * r * 0.27 - (18 + i % 5 * 7) * 4 * t * (1 - t);
    const size = (i % 3 + 2) * (1 - t);
    g.fillStyle(i % 2 ? color : 0xffebbd, 1 - t)
      .fillTriangle(px - size, py, px + size, py + size, px + dx * size * 2, py - size * 2);
  }
}

function dissolve(g: Pen, hit: Impact) {
  const t = (hit.age - 0.025) / 0.22;
  if (t < 0 || t >= 1) return;
  for (let i = 0; i < 18; i++) {
    const angle = i * 2.4;
    const r = (14 + i % 5 * 8) * Math.sqrt(t);
    const x = hit.x + r * Math.cos(angle);
    const y = hit.y - 16 + r * Math.sin(angle) * 0.65 - t * (22 + i % 4 * 12);
    const s = (1 - t) * (2 + i % 4);
    g.fillStyle(i % 3 ? hit.color : 0xffffff, 1 - t * t)
      .fillTriangle(x, y - s, x + s * 0.7, y, x, y + s)
      .fillTriangle(x, y - s, x - s * 0.7, y, x, y + s);
  }
}

export class HitEffects {
  private readonly ground: Pen;
  private readonly sparks: Pen;
  private readonly active: Impact[] = [];
  private readonly free: Phaser.GameObjects.Text[] = [];
  private shaken?: number;

  constructor(private readonly scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(0.8);
    this.sparks = scene.add.graphics().setDepth(5);
  }

  add(hit: Hit, point: Point, facing: Point) {
    const style = impactStyle(hit, facing);
    if (style.stage === 3 && this.shaken !== hit.instance) {
      this.shaken = hit.instance;
      this.scene.cameras.main.shake(90, 0.0025, false);
    }
    const proc = Object.hasOwn(reactionNames,hit.sourceId) ? reactionNames[hit.sourceId as keyof typeof reactionNames] : "";
    const label = this.free.pop() ?? this.scene.add.text(0, 0, "", {
      fontFamily: "Consolas, monospace", fontStyle: "bold", fontSize: "26px",
      stroke: "#101927", strokeThickness: 4,
    }).setOrigin(0.5).setDepth(6);
    const camera = this.scene.cameras.main;
    const offset = hit.critical ? 82 : 60;
    const side = point.x - camera.scrollX < offset + 52 ? 1
      : camera.scrollX + camera.width - point.x < offset + 52 ? -1 : facing.x < 0 ? -1 : 1;
    label.setVisible(true).setAlpha(1).setX(point.x + offset * side)
      .setFontSize(proc ? 18 : 26)
      .setText((proc ? proc+" " : "") + "−" + hit.applied + (hit.critical ? "!" : ""))
      .setColor(hit.critical ? "#ffda56" : style.shield ? "#79dcff" : proc ? "#ffdf9d" : "#edfcff");
    // 同一批命中的相邻目标分行显示，后续帧沿各自的高度上浮。
    const lane = [0, -38, 38, -76, 76].find(dy =>
      this.active.every(other => other.age > 0.08
        || Math.abs(other.label.x - label.x) > (label.width + other.label.width) * 0.72
        || Math.abs(other.y + other.lane - point.y - dy) >= 36)
    ) ?? 0;
    this.active.push({ ...style, x: point.x, y: point.y, age: 0, lane, label });
  }

  reset() {
    this.shaken = undefined;
    this.ground.clear();
    this.sparks.clear();
    for (const hit of this.active) this.free.push(hit.label.setVisible(false));
    this.active.length = 0;
  }

  update(dt: number) {
    if (!this.active.length) return;
    this.ground.clear();
    this.sparks.clear();
    for (let i = this.active.length - 1; i >= 0; i--) {
      const hit = this.active[i];
      hit.age += dt;
      const t = hit.age / lifetime;
      if (t >= 1) {
        this.free.push(hit.label.setVisible(false));
        this.active.splice(i, 1);
        continue;
      }
      hit.label.setY(hit.y + hit.lane - 32 - 56 * (1 - (1 - t) ** 2)).setAlpha(Math.min(1, 2 - 2 * t))
        .setScale(hit.critical ? 1.32 + 0.35 * Math.max(0, 1 - t * 5) : 1);
      if (hit.stage === 3) slam(this.ground, this.sparks, hit);
      flash(this.sparks, hit);
      if (hit.kill) dissolve(this.sparks, hit);
    }
  }
}
