import type Phaser from "phaser";
import type { Point } from "../core/contracts";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { capture } from "./SkillEffects";

type Ghost = { sprite: Phaser.GameObjects.Image; born: number };

export class PerfectDodgeEffect {
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly ghosts: Ghost[] = [];
  private origin?: Point;
  private angle = 0;
  private last?: Point;

  constructor(private readonly scene: Phaser.Scene) {
    this.light = scene.add.graphics().setDepth(4.6);
    this.label = scene.add.text(0, 0, "完美闪避", {
      fontFamily: "Microsoft YaHei, sans-serif", fontSize: "17px", fontStyle: "bold",
      color: "#deffff", stroke: "#164466", strokeThickness: 4,
    }).setDepth(6).setOrigin(0.5).setVisible(false);
  }

  start(player: PlaceholderPlayer, source: Point) {
    const { x, y } = player.position;
    this.origin = { x, y: y - 32 };
    this.angle = Math.atan2(source.y - y, source.x - x);
    this.label.setVisible(true);
    this.update(player, 0);
  }

  reset() {
    this.light.clear();
    this.label.setVisible(false);
    this.origin = this.last = undefined;
    for (const ghost of this.ghosts) ghost.sprite.setVisible(false);
  }

  update(player: PlaceholderPlayer, progress?: number) {
    if (!this.origin) return;
    if (progress === undefined) return this.reset();
    const p = progress;
    const { x, y } = this.origin;
    const pos = player.position;
    player.sprite.setAlpha(1);
    this.label.setPosition(pos.x, pos.y - 92 - 14 * p).setAlpha(Math.min(1, (1 - p) * 4));

    // 固定接触点，按真实位移留影。贴墙时没有穿墙轨迹，最多复用四个残影。
    if (p < 0.8 && (!this.last || Math.hypot(pos.x - this.last.x, pos.y - this.last.y) >= 18)) {
      const ghost = this.ghosts.find(g => !g.sprite.visible) ?? this.makeGhost(player);
      ghost.born = p;
      capture(ghost.sprite, player.sprite);
      this.last = { x: pos.x, y: pos.y };
    }
    for (const ghost of this.ghosts) {
      if (!ghost.sprite.visible) continue;
      const fade = Math.max(0, 1 - (p - ghost.born) / 0.42);
      ghost.sprite.setAlpha(0.62 * fade * (1 - p)).setVisible(fade > 0);
    }

    const g = this.light.clear();
    // 两侧流光沿实际位移展开，使用 Canvas 渲染时也能辨认轨迹。
    const dx = pos.x - x, dy = pos.y - 32 - y;
    const distance = Math.hypot(dx, dy);
    if (distance > 12) {
      for (const side of [-1, 1]) {
        const offset = side * 21 / distance;
        const x0 = pos.x - dy * offset, y0 = pos.y - 32 + dx * offset;
        const length = Math.min(1, (side > 0 ? 56 : 78) / distance);
        g.lineStyle(3, 0x3dceff, 0.54 * (1 - p)).lineBetween(x0, y0, x0 - dx * length, y0 - dy * length);
        g.lineStyle(1, 0xd7ffff, 1 - p).lineBetween(x0, y0, x0 - dx * length, y0 - dy * length);
      }
    }
    const t = Math.min(1, p / 0.68);
    const fade = (1 - t) ** 2;
    if (fade === 0) return;
    const r = 32 + 46 * (1 - (1 - t) ** 3);
    const a = this.angle;
    for (let i = 0; i < 3; i++) {
      const start = a + i * Math.PI * 2 / 3 + t * 1.8 - 0.8;
      g.lineStyle(6, 0x489fff, 0.4 * fade).beginPath().arc(x, y, r, start, start + 1.65).strokePath();
      g.lineStyle(2, 0xadffff, fade).beginPath().arc(x, y, r, start, start + 1.65).strokePath();
    }
    const sx = x + Math.cos(a) * 33, sy = y + Math.sin(a) * 33;
    g.fillStyle(0x61faff, 0.35 * fade).fillCircle(sx, sy, 18 * fade);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4 - 0.28;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const len = (i % 2 ? 15 : i % 4 ? 28 : 54) * (1 - t);
      g.fillStyle(i % 2 ? 0x72faff : 0xffffff, fade)
        .fillTriangle(sx - dy * 4, sy + dx * 4, sx + dy * 4, sy - dx * 4, sx + dx * len, sy + dy * len);
    }
  }

  private makeGhost(player: PlaceholderPlayer): Ghost {
    if (this.ghosts.length === 4) return this.ghosts.reduce((a, b) => a.born < b.born ? a : b);
    const sprite = this.scene.add.image(0, 0, player.sprite.texture.key).setDepth(1.6).setTintFill(0x65eeff);
    const ghost = { sprite, born: 0 };
    this.ghosts.push(ghost);
    return ghost;
  }
}
