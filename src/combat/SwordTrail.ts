import { frameDirection } from "../player/Facing";
import type Phaser from "phaser";
import type { Point } from "../core/contracts";

type Pen = Phaser.GameObjects.Graphics;

// 以武器实际尖端为局部原点。所有尺寸按同一比例缩放，不改变攻击判定。
const thrustExtension = 30;

export function thrustTrail(
  g: Pen, tip: Point, facing: Point, wind: number, swing: number, recovery: number,
): void {
  g.setPosition(tip.x, tip.y).setRotation(Math.atan2(facing.y, facing.x));
  const fade = Math.max(0, 1 - recovery * 2.8);
  if (!fade) return;
  if (!swing) {
    g.fillStyle(0x98fcff, wind * 0.35).fillCircle(0, 0, 2 + wind * 2);
    g.lineStyle(1, 0xdfffff, wind).lineBetween(0, -4 * wind, 0, 4 * wind);
    return;
  }
  const front = thrustExtension * (1 - (1 - Math.min(1, swing * 2.5)) ** 3);
  const scale = front / 60;
  const tail = -32 * scale;
  const knee = tail + (front - tail) * 0.3;
  for (const [width, color, alpha] of [[16, 0x1ecaff, 0.22], [8, 0x42eaff, 0.85], [3, 0xffffff, 1]]) {
    const y = width * scale;
    g.fillStyle(color, alpha * fade).fillPoints([
      { x: tail, y: 0 }, { x: knee, y }, { x: front, y: 0 }, { x: knee, y: -y },
    ], true);
  }
  for (const sign of [-1, 1]) {
    g.lineStyle(1, 0xabffff, fade * 0.9)
      .lineBetween(tail, sign * 18 * scale, front * 0.86, sign * 5 * scale);
  }
}

// 按动作进度采样，保留关键帧之间的剑尖位移。每个场景独立持有轨迹。
export class TipTrail {
  private readonly samples: (Point & { phase: number })[] = [];
  private stage = 0;

  reset(): void {
    this.samples.length = 0;
    this.stage = 0;
  }

  render(g: Pen, tip: Point, facing: Point, stage: number, wind: number, swing: number, recovery: number): void {
    const frame = frameDirection(facing);
    const vertical = frame === 2 || frame === 6;
    const depth = stage > 1 && vertical ? 1.8 : 4;
    if (g.depth !== depth) g.setDepth(depth);
    if (stage === 1) {
      this.reset();
      thrustTrail(g, tip, facing, wind, swing, recovery);
    } else {
      this.draw(g, tip, stage, swing, recovery, !vertical);
    }
  }

  draw(g: Pen, tip: Point, stage: number, swing: number, recovery: number, lateral = false): void {
    const phase = swing + recovery * 2;
    if (stage !== this.stage || !swing || phase < (this.samples.at(-1)?.phase ?? 0)) this.reset();
    this.stage = stage;
    if (recovery >= 0.46) {
      this.reset();
      return;
    }
    while (this.samples.length && phase - this.samples[0].phase > 1.05) this.samples.shift();
    this.samples.push({ x: tip.x, y: tip.y, phase });
    if (!swing) return;

    // 在剑尖的局部坐标绘制，最后一个采样点始终为 (0, 0)。
    g.setPosition(tip.x, tip.y).setRotation(0);
    const color = stage === 2 ? 0xb699ff : 0xffad45;
    const fade = (1 - recovery / 0.46) ** 2;
    const width = stage === 2 ? 8 : 11;
    // 以走过的距离收尖，避免关键帧间的大跨度产生等宽矩形或断口。
    const path = this.samples.map(p => ({ x: p.x - tip.x, y: p.y - tip.y, distance: 0 }));
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      b.distance = a.distance + Math.hypot(b.x - a.x, b.y - a.y);
    }
    const length = path[path.length - 1].distance;
    if (length > 0.5) {
      const center: Point[] = [];
      let segment = 1;
      for (let i = 0; i <= 24; i++) {
        const d = length * i / 24;
        while (segment < path.length - 1 && path[segment].distance < d) segment++;
        const a = path[segment - 1], b = path[segment];
        const u = (d - a.distance) / (b.distance - a.distance || 1);
        center.push({ x: a.x + u * (b.x - a.x), y: a.y + u * (b.y - a.y) });
      }
      // 侧向动作跨帧时握点横向跳动较大。平滑等距采样点，固定首尾。
      if (lateral) {
        for (let pass = 0; pass < 3; pass++) {
          const prev = center.slice();
          for (let i = 1; i < 24; i++) {
            const k = Math.min(i, 24 - i, 3);
            const a = prev[i - k], b = prev[i], c = prev[i + k];
            center[i] = { x: (a.x + 2 * b.x + c.x) / 4, y: (a.y + 2 * b.y + c.y) / 4 };
          }
        }
      }
      for (const [size, tint, alpha] of [[width * 1.8, color, 0.22], [width, color, 0.86], [2, 0xffffff, 1]]) {
        const outline: Point[] = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          const { x, y } = center[i];
          const r = size * Math.sin(Math.PI * t) * (0.5 + t);
          outline.push({ x: x + r, y });
          outline.unshift({ x: x - r, y });
        }
        g.fillStyle(tint, alpha * fade).fillPoints(outline, true);
      }
    }
    g.fillStyle(color, 0.5 * fade).fillCircle(0, 0, 7);
    g.fillStyle(0xffffff, fade).fillCircle(0, 0, 3);
    // 下劈切到落地帧时才出现冲击环。
    if (stage === 3 && swing >= 0.6) {
      const spread = 9 + 38 * (phase - 0.6);
      g.lineStyle(2, color, fade).strokeEllipse(0, 0, spread * 2, spread * 0.48);
      for (const side of [-1, 1]) {
        g.fillStyle(0xffdf99, fade).fillTriangle(0, 0, side * 9, -3, side * spread, -spread * 0.52);
      }
    }
  }
}
