import Phaser from "phaser";
import type { Point } from "../core/contracts";
import { rooftopDefeat, rooftopWhiteout } from "../story/chapterOne";

const { freezeMs, durationMs } = rooftopDefeat;
const unit = (v: number) => Phaser.Math.Clamp(v, 0, 1);
const smooth = (v: number) => Phaser.Math.Easing.Sine.InOut(unit(v));
const white = rooftopWhiteout.color;

// 在最后一次绘制的翼膜上采样。像素和从该处飞起的星尘共用同一消散时刻。
function disintegrate(skin: Phaser.Textures.CanvasTexture, body: Phaser.GameObjects.Image) {
  const { width, height, context } = skin;
  const frame = context.getImageData(0, 0, width, height);
  const pixels = frame.data;
  const motes: {x: number; y: number; t: number; dx: number; dy: number; size: number}[] = [];
  const byTime = Array.from({ length: 121 }, () => [] as number[]);
  const transform = body.getWorldTransformMatrix();
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const x = i / 4 % width - width / 2, y = Math.floor(i / 4 / width) - height / 2;
    const noise = Math.sin(x * 0.14 + y * 0.19) * 0.03 + Math.random() * 0.12;
    const t = unit(0.94 - Math.hypot(x, y * 1.26) / 237 + noise);
    byTime[Math.floor(t * 120)].push(i);
    if (pixels[i + 3] > 70 && Math.random() < 0.017) {
      const p = transform.transformPoint(x, y);
      motes.push({ x: p.x, y: p.y, t, dx: Math.random() * 620 - 310,
        dy: 75 + Math.random() * 290, size: 0.65 + Math.random() * 1.6 });
    }
  }
  let last = -1;
  return (g: Phaser.GameObjects.Graphics, time: number, reduced: boolean) => {
    const step = Math.min(129, Math.floor(time * 120));
    if (step > last) {
      for (let n = last + 1; n <= step; n++) {
        for (const i of byTime[n] ?? []) {
          pixels[i] = 255;
          pixels[i + 1] = 244;
          pixels[i + 2] = 176;
        }
        for (const i of byTime[n - 8] ?? []) pixels[i + 3] = 0;
      }
      context.putImageData(frame, 0, 0);
      skin.refresh();
      last = step;
    }
    for (const { x, y, t, dx, dy, size } of motes) {
      const age = time - t;
      if (age < 0 || age > 1.28) continue;
      const travel = (reduced ? 0.18 : 1) * age;
      const sx = x + dx * travel + Math.sin(travel * 6 + dy) * travel * 29;
      const sy = y - dy * travel + travel * travel * 74;
      const a = unit((1.28 - age) * 2) * (0.7 + 0.3 * Math.cos(age * 16 + dx));
      g.fillStyle(dx > 0 ? 0xffcd58 : 0x93ffff, a * 0.28).fillCircle(sx, sy, size * 2.4);
      g.fillStyle(white, a).fillCircle(sx, sy, size);
      if (size > 2.12) g.fillRect(sx - 5, sy, 10, 0.8).fillRect(sx, sy - 7, 0.8, 14);
    }
  };
}

export class RooftopDefeat {
  private ms = 0;
  private readonly reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly drawRay: ReturnType<typeof disintegrate>;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly shade: Phaser.GameObjects.Rectangle;
  private readonly veil: Phaser.GameObjects.Rectangle;

  constructor(
    private readonly scene: Phaser.Scene,
    playerAt: Point,
    private readonly body: Phaser.GameObjects.Image,
    skin: Phaser.Textures.CanvasTexture,
  ) {
    this.drawRay = disintegrate(skin, body.clearTint().setAlpha(1));
    this.shade = scene.add.rectangle(640, 360, 1280, 720, 0x081935).setDepth(-1);
    scene.add.ellipse(playerAt.x, playerAt.y + 8, 46, 14, 0x13203a, 0.28);
    this.light = scene.add.graphics().setDepth(5);
    this.veil = scene.add.rectangle(640, 360, 1280, 720, white).setDepth(6);
    this.update(0);
  }

  update(delta: number) {
    this.ms = Math.min(this.ms + delta, durationMs);
    const ms = this.ms;
    const camera = this.scene.cameras.main;
    const g = this.light.clear();
    const { x, y } = this.body;
    const push = this.reduced ? 0 : 0.23 * smooth(ms / freezeMs) + 0.76 * smooth(ms / 2600);
    const zoom = 1 + push;
    const halfX = 640 / zoom, halfY = 360 / zoom;
    camera.setZoom(zoom).centerOn(
      Phaser.Math.Clamp(x, halfX, 1280 - halfX), Phaser.Math.Clamp(y, halfY, 720 - halfY));
    const flash = 1 - smooth(ms / 570);
    this.shade.setAlpha(0.57 + 0.21 * flash);
    this.veil.setAlpha(Math.max(this.reduced ? 0 : flash * 0.18, smooth((ms - durationMs + 560) / 560)));
    this.drawRay(g, (ms - freezeMs) / 1820, this.reduced);
    if (flash > 0) {
      g.lineStyle(3, white, flash).strokeCircle(x, y, 45 + 115 * (1 - flash));
      for (const length of [440, 148]) {
        const dy = length === 440 ? -80 : 125;
        g.fillStyle(white, flash).fillTriangle(x - length, y - dy, x + length, y + dy, x, y + 11 * flash);
      }
    }
    return ms === durationMs;
  }
}
