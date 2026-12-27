import type Phaser from "phaser";
import type { Point } from "../core/contracts";
import { skills } from "../config/build";
import type { SkillZones } from "../skills/SkillZones";

type Ink = Phaser.GameObjects.Graphics;
type Flash = SkillZones["flashes"][number];
const tau = Math.PI * 2;
const gold = 0xffbe26, white = 0xffffda;

// 以出招实例和战斗时间确定纹路。顿帧和暂停时保持形状，不消费战斗随机数。
function noise(seed: number) {
  const n = Math.sin(seed * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function arc(g: Ink, path: Point[], width: number, alpha: number) {
  g.lineStyle(width * 5, 0xff8510, alpha * 0.14).strokePoints(path)
    .lineStyle(width * 2, gold, alpha * 0.82).strokePoints(path)
    .lineStyle(width, white, alpha).strokePoints(path);
}

function bolt(g: Ink, { x, y }: Point, seed: number, age: number, core: boolean) {
  const strength = Math.max(0, 1 - age / 0.17);
  const height = Math.min(760, y - g.scene.physics.world.bounds.top);
  if (!strength || height <= 0) return;
  if (core) {
    // 天罚的直射光柱由外向内收束，主电弧沿光柱边缘游走。
    const width = 10 * strength ** 1.6;
    for (const [scale, color, opacity] of [[4, 0xff7414, 0.08], [2, 0xff9810, 0.22],
      [1, gold, 0.6], [0.56, 0xffed76, 1], [0.27, white, 1]]) {
      const r = scale * width;
      g.fillStyle(color, opacity * Math.sqrt(strength)).fillRect(x - r, y - height, r * 2, height);
    }
  }
  const frame = Math.floor(age * 34);
  const k = seed * 97 + frame * 53;
  const path = [{ x, y }];
  for (let i = 1; i <= Math.ceil(height / 19); i++) {
    const dy = Math.min(height, i * 19);
    const dx = 12 * Math.sin(i * 0.64 + seed) + 17 * (noise(k + i) - 0.5);
    const p = { x: x + dx, y: y - dy };
    const prev = path[path.length - 1];
    path.push({ x: (prev.x + p.x) / 2 + 10 * (noise(k + i + 101) - 0.5), y: (prev.y + p.y) / 2 }, p);
    if (i % 5 === 2 && dy > 78) {
      const sign = noise(k + i + 73) > 0.5 ? 1 : -1;
      const fork = [p];
      for (let j = 1; j <= 5; j++) fork.push({
        x: p.x + sign * (j * 6 + noise(k + j + i) * 13),
        y: p.y + j * 12 + 16 * noise(k + j * i),
      });
      arc(g, fork, 0.85, strength * 0.67);
    }
  }
  arc(g, path, (frame % 2 ? 1.9 : 4.2) * strength, Math.sqrt(strength));
}

export function drawThunder(rear: Ink, front: Ink, f: Flash) {
  const { center, age, radius, instance, core } = f;
  const { x, y } = center;
  const t = Math.min(1, age / 0.32), fade = 1 - t;
  const r = core ? skills.thunder.core : radius * 0.44;
  rear.fillStyle(gold, 0.11 * fade).fillCircle(x, y, radius)
    .lineStyle(1.5, gold, fade * 0.8).strokeCircle(x, y, radius);
  if (core) {
    rear.fillStyle(0xff8c19, fade * 0.35).fillCircle(x, y, r)
      .lineStyle(3, 0xffec8c, fade).strokeCircle(x, y, r);
    const ring = r * (0.48 + 0.52 * Math.min(1, t * 4));
    front.lineStyle(2, white, fade ** 2).strokeEllipse(x, y, ring * 2, ring * 1.22);
  }

  // 电纹沿实际判定圆铺开，天罚的增伤半径只影响中心光效。
  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const k = instance * 113 + i * 17;
    const a = (i + noise(k) * 0.5) * tau / rays;
    const path = [center];
    for (let j = 1; j <= 10; j++) {
      const theta = a + 0.24 * (noise(k + j) - 0.5);
      const d = radius * j / 10;
      path.push({ x: x + Math.cos(theta) * d, y: y + Math.sin(theta) * d });
    }
    const alpha = fade * (0.55 + 0.45 * noise(k + Math.floor(t * 8)));
    arc(rear, path, 0.9, alpha);
    const fork = [path[6]];
    for (let j = 1; j <= 3; j++) {
      const theta = a + (i % 2 ? 1 : -1) * (0.075 * j + noise(k + 10 + j) * 0.1);
      const d = radius * (0.6 + j * 0.1);
      fork.push({ x: x + Math.cos(theta) * d, y: y + Math.sin(theta) * d });
    }
    arc(rear, fork, 0.6, alpha * 0.7);
  }
  bolt(front, center, instance, age, !!core);
  const hot = fade ** 3;
  for (let i = 8; i >= 1; i--) {
    front.fillStyle(i < 3 ? white : i < 5 ? gold : 0xff7612, hot * (i < 3 ? 0.9 : 0.16))
      .fillEllipse(x, y, i * r * 0.25, i * r * 0.16);
  }
  const count = core ? 38 : 15;
  for (let i = 0; i < count; i++) {
    const k = instance + i * 7;
    const a = i * tau / count + noise(k) * 0.22;
    const dx = Math.cos(a), dy = Math.sin(a) * 0.8;
    const d = r * (0.55 + 0.45 * noise(k + 2));
    const end = d * (0.5 + 0.5 * Math.sqrt(t));
    const start = d * Math.sqrt(t);
    const width = (core ? 2.4 : 1.4) * fade;
    front.fillStyle(i % 3 ? gold : white, fade).fillTriangle(
      x + dx * start - dy * width, y + dy * start + dx * width,
      x + dx * start + dy * width, y + dy * start - dx * width,
      x + dx * end, y + dy * end);
    if (i % 2) front.fillStyle(white, fade).fillCircle(x + dx * end, y + dy * end - 34 * t * fade, 1.5 * fade);
  }
}
