import type Phaser from "phaser";
import { roof, skyRay } from "../config/skyRay";
import type { Point } from "../core/contracts";
import { along, distance, floorPoint, rotation, spacing, trackEnd } from "../levels/Rooftop";
import type { SkyRay } from "./SkyRay";
import { smooth, sweepTravel, wingTip, type RayFrame } from "./SkyRayMotion";

type Ink = Phaser.GameObjects.Graphics;
const { wing, rush } = skyRay;
const pi = Math.PI;
const white = 0xfffef3;
const warning = 0xe12e51;
const palettes = [
  { ink: 0x1457bc, mid: 0x10bcff, light: 0x9dffff },
  { ink: 0xc52829, mid: 0xff8b14, light: 0xffec86 },
];
type Palette = typeof palettes[number];

function arc(at: Point, radius: number, start: number, span: number, steps = 32) {
  return Array.from({ length: steps + 1 }, (_, i) => along(at, start + span * i / steps, radius));
}

// 两端都包含在逐步扫掠的伤害范围内，掠过后的火焰使用自身较窄的半径。
export function capsule(from: Point, to: Point, heading: number, radius: number) {
  return [...arc(from, radius, heading + pi/2, pi, 20), ...arc(to, radius, heading - pi/2, pi, 20)];
}

export function glint(g: Ink, at: Point, size: number, color: number, alpha = 1) {
  if (size < 0.25 || alpha <= 0) return;
  const { x, y } = at;
  g.fillStyle(color, 0.14 * alpha).fillCircle(x, y, size * 1.3)
    .fillStyle(color, 0.44 * alpha).fillCircle(x, y, size * 0.54);
  g.fillStyle(white, alpha);
  for (let i = 0; i < 4; i++) {
    const a = i * pi/2;
    const tip = along(at, a, size * (i % 2 ? 1.25 : 0.85));
    const dx = Math.sin(a) * size * 0.21, dy = Math.cos(a) * size * 0.21;
    g.fillTriangle(x - dx, y + dy, x + dx, y - dy, tip.x, tip.y);
  }
}

function streak(g: Ink, tail: Point, head: Point, width: number, color: number, alpha: number) {
  const length = distance(tail, head);
  if (length < 0.01 || alpha <= 0) return;
  const dx = (head.y - tail.y) / length * width / 2;
  const dy = (tail.x - head.x) / length * width / 2;
  g.fillStyle(color, alpha).fillTriangle(tail.x, tail.y, head.x - dx, head.y - dy, head.x + dx, head.y + dy);
}

// 速度与长度不同的晶屑沿冲击方向散开，位置只由招式时间决定。
function burst(g: Ink, at: Point, heading: number, span: number, p: number, colors: Palette) {
  if (p >= 1) return;
  for (let i = 0; i < 15; i++) {
    const t = Math.max(0, p * 1.2 - i % 4 * 0.06);
    const angle = heading + span * (((i * 7) % 15) / 14 - 0.5);
    const d = (1 - (1 - Math.min(1, t)) ** 2) * (38 + (i*47) % 83);
    const end = along(at, angle, d);
    const start = along(at, angle, d - (1 - p) * (6 + i%5 * 5));
    streak(g, start, end, 5, colors.mid, 0.92 * (1 - p));
    streak(g, start, end, 2, white, 1 - p);
    if (i % 3 === 0) glint(g, end, 4 * (1 - p), colors.light);
  }
}

// 预警和刃光从抬起的翼侧向前方收拢。整片底色始终表示本段的瞬时伤害范围。
export function sweepEdge(b: Pick<SkyRay, "side" | "sweepCenter" | "phase" | "position">, t: number) {
  const angle = b.sweepCenter + b.side * wing.arc[b.phase] * (0.5 - t);
  return along(b.position, angle, wing.radius[b.phase]);
}

export function drawSweep(g: Ink, air: Ink, b: SkyRay, frame: RayFrame) {
  const { action, progress: p, side, position: at, phase, sweepCenter } = b;
  const tip = wingTip(frame, -side);
  const colors = palettes[phase];
  const active = action === "sweep";
  const charge = action === "lift" ? p * 0.45 : action === "wingWarn" ? 0.45 + p * 0.55 : 1 - p;
  glint(air, tip, charge * 16, active ? colors.mid : warning);
  if (action === "lift") return;
  const radius = wing.radius[phase];
  const span = -side * wing.arc[phase];
  const start = sweepCenter - span/2;
  const edge = arc(at, radius, start, span);
  const area = [at, ...edge];
  g.fillStyle(active ? colors.ink : warning, active ? 0.36 : 0.15 + 0.28 * p).fillPoints(area, true);
  g.lineStyle(3, active ? colors.ink : warning).strokePoints(area, true);
  g.lineStyle(1.5, white, 0.84).strokePoints(arc(at, radius-5, start, span));
  if (!active) {
    g.lineStyle(5, 0xffad4d, 0.8).strokePoints(arc(at, radius - 2, start, span * p));
    g.lineStyle(2, white).strokePoints(arc(at, radius - 2, start, span * p));
    for (let i = 1; i <= 9; i++) {
      const a = start + span * i / 10;
      const tick = along(at, a, radius - (i % 5 ? 11 : 19));
      const rim = along(at, a, radius - 5);
      g.lineStyle(2, white, 0.8).lineBetween(tick.x, tick.y, rim.x, rim.y);
    }
    const edgePoint = sweepEdge(b, p);
    glint(g, edgePoint, 8 + 4*p, 0xff891f);
    g.lineStyle(3, 0xffec9a, 0.9).strokePoints(arc(at, radius * smooth(p), start, span));
    return;
  }
  const t = sweepTravel(p);
  const head = sweepEdge(b, t);
  const fade = smooth(p / 0.08) * (1 - smooth((p - 0.72) / 0.28));
  // 晶翼至地面刃尖之间是一条弯曲的光带，外缘取实际扇形半径。
  const mid = along(at, start + span * (Math.max(0, t - 0.17)), radius * 0.74);
  const bridge = Array.from({length: 17}, (_, i) => {
    const u = i / 16, v = 1 - u;
    return {x: v*v*tip.x + 2*v*u*mid.x + u*u*head.x, y: v*v*tip.y + 2*v*u*mid.y + u*u*head.y};
  });
  for (const [width, color, alpha] of [[23, colors.mid, 0.32], [10, colors.light, 0.85], [3, white, 1]]) {
    air.lineStyle(width, color, alpha*fade).strokePoints(bridge);
  }
  for (const [width, color, alpha] of [[49, colors.mid, 0.58], [25, colors.light, 0.84], [11, white, 1]]) {
    const tail = edge.map((_, i) => {
      const k = i / (edge.length - 1);
      return along(at, start + span * t * k, radius - width * Math.sin(k * pi * 0.73) * fade);
    });
    g.fillStyle(color, alpha*fade).fillPoints([...arc(at, radius, start, span*t), ...tail.reverse()], true);
  }
  g.lineStyle(2, colors.light).strokePoints(arc(at, radius * 0.64, start, span*t));
  glint(air, head, 17, colors.mid, fade);
  burst(air, head, start + span*t - side*pi/2, 1.7, p, colors);
}

export function drawRush(g: Ink, air: Ink, b: SkyRay, frame: RayFrame) {
  const { position: at, heading, endpoint, action, progress: p, phase, time } = b;
  const active = action === "rush";
  const colors = palettes[phase];
  const length = distance(at, endpoint);
  const route = capsule(at, endpoint, heading, rush.radius);
  g.fillStyle(active ? colors.mid : warning, active ? 0.23 : 0.16 + p * 0.24).fillPoints(route, true);
  g.lineStyle(2.5, active ? colors.ink : warning).strokePoints(route, true);
  const load = active ? 1 : smooth(p);
  const nose = along(at, heading, length * load);
  g.lineStyle(3, white, 0.94).strokePoints(arc(nose, rush.radius - 3, heading - pi/2, pi));
  for (const sign of [-1, 1]) {
    const a = heading + sign*pi/2;
    const from = along(at, a, rush.radius - 3), to = along(nose, a, rush.radius - 3);
    g.lineStyle(2, white, 0.9).lineBetween(from.x, from.y, to.x, to.y);
    const tip = wingTip(frame, sign);
    if (!active) {
      glint(air, tip, 11 * load, colors.mid);
      streak(air, tip, along(at, heading, 30), 4, colors.light, load);
    }
  }
  for (let d = 18 + time * 145 % 57; d < length + 14; d += 57) {
    const tip = along(at, heading, d);
    for (const sign of [-1, 1]) {
      const tail = along(tip, heading + sign*2.29, 23);
      streak(g, tail, tip, 7, white, 0.96);
    }
  }
  if (!active) return;
  // 在双翼后保留速度线，最前端的弧紧贴本帧的碰撞圆。
  const speed = rush.speed[phase];
  const age = b.elapsed;
  for (let i=0; i<18; i++) {
    const f = (time * 3.5 + i * 0.618) % 1;
    const lateral = (i % 2 ? 1 : -1) * (36 + i*13 % 49);
    const point = along(at, heading + pi/2, lateral);
    const head = along(point, heading, 21 - f * 112);
    const tail = along(head, heading, -Math.min(age, 0.06 + i%5 * 0.018) * speed);
    streak(g, tail, head, 3 + i%4, i%3 ? colors.light : colors.mid, 0.85*(1-f));
  }
  const bow = arc(at, rush.radius, heading - 1.46, 2.92);
  g.lineStyle(12, colors.mid, 0.44).strokePoints(bow).lineStyle(3, white).strokePoints(bow);
  glint(g, along(at, heading, rush.radius), 11, colors.mid);
}

export function fanCharge(b: Pick<SkyRay,"action" | "progress">) {
  return b.action === "fold" ? smooth(b.progress) : b.action === "open" ? 1 : 0;
}

export function drawFan(g: Ink, air: Ink, b: SkyRay, frame: RayFrame, style: { core: number; edge: number }) {
  const { phase, action, progress: p, position: at } = b;
  const { core, edge } = style;
  const colors = palettes[phase];
  const charge = fanCharge(b);
  const release = action === "open" ? smooth(p) : 0;
  const muzzle = along(at, b.heading, 36 * (1 - release));
  for (const angle of b.rays) {
    const to = trackEnd(at, angle, roof.edge, roof.edge * 2);
    g.lineStyle(5, edge, 0.38 + charge*0.47).lineBetween(at.x, at.y, to.x, to.y);
    g.lineStyle(1.5, core, 0.72 + charge*0.28).lineBetween(at.x, at.y, to.x, to.y);
    const d = Math.min(distance(at,to), 95 + charge * 49);
    const head = along(at, angle, d);
    for (const sign of [-1, 1]) {
      const winglet = along(head, angle + sign * 2.48, 15);
      streak(g, winglet, head, 4.8, edge, 0.92);
    }
    glint(g, head, 3 + charge*4, colors.mid);
  }
  for (const sign of [-1, 1]) {
    const tip = wingTip(frame, sign);
    glint(air, tip, 12 * charge, colors.mid);
    // 双翼收束时，晶砂沿弧线流向发射点。
    for (let i=0;i<9;i++) {
      const t = (b.time * 1.65 + i/9) % 1;
      const curve = Math.sin(pi*t);
      const point = { x: tip.x + (muzzle.x-tip.x)*t + sign*curve*20,
        y: tip.y + (muzzle.y-tip.y)*t - curve*13 };
      glint(air, point, 4*curve, colors.mid, charge * (1 - release));
    }
  }
  air.lineStyle(2.2, colors.mid, charge).strokeCircle(muzzle.x, muzzle.y, 26 - 15*charge + 16*release);
  glint(air, muzzle, charge * (15 + release*11), colors.mid);
}

export function drawRelease(g: Ink, b: SkyRay, kind: "rush" | "open") {
  const p = b.elapsed / (kind === "rush" ? 0.32 : 0.23);
  if (p >= 1) return;
  const colors = palettes[b.phase];
  const at = b.position;
  const r = 15 + 64 * (1 - (1-p)**2);
  const edge = arc(at, r, b.heading - 1.65, 3.3);
  g.lineStyle(9*(1-p), colors.mid, 0.65*(1-p)).strokePoints(edge)
    .lineStyle(2, white, 1-p).strokePoints(edge);
  burst(g, at, b.heading, kind === "rush" ? 3.6 : skyRay.fan.arc[b.phase], p, colors);
}

// 在相邻安全瓣之间放电，按地砖半径投影，预警与爆发共用同一条路径。
export function tideBolt(wave: number, sector: number, time: number) {
  const middle = rotation(wave) + spacing * (sector + 0.5);
  const gap = spacing / 2 - skyRay.tide.waves[wave].halfAngle;
  return Array.from({ length: 21 }, (_, i) => {
    const angle = middle + gap * (0.37 * Math.sin(i*2.35 + sector + time*5) + 0.14 * Math.sin(i*7.8 - time*9));
    return floorPoint(roof.edge * i/20, angle);
  });
}

export function drawTideBolt(g: Ink, b: SkyRay, sector: number) {
  const path = tideBolt(b.wave, sector, b.time);
  const flash = b.action === "shock";
  const p = b.progress;
  const strength = flash ? 1 - p : p;
  const front = flash ? 0 : (1 - p) * (path.length - 1);
  const i = Math.floor(front);
  const a = path[i], z = path[i + 1] ?? a;
  const head = { x: a.x + (z.x-a.x)*(front-i), y: a.y + (z.y-a.y)*(front-i) };
  const charged = [head, ...path.slice(i + 1)];
  g.lineStyle(1, white, 0.32).strokePoints(path);
  g.lineStyle(flash ? 15 : 6, 0xff9a19, 0.56*strength).strokePoints(charged);
  g.lineStyle(flash ? 6 : 2.5, 0xffed73, 0.94*strength).strokePoints(charged);
  g.lineStyle(flash ? 2.5 : 1, white, strength).strokePoints(charged);
  if (flash) {
    for (let j = 4; j < path.length; j += 5) glint(g, path[j], 12 * strength, 0xffb32a);
  } else {
    glint(g, head, 7 + 4*p, 0xffb32a);
  }
}

// 外圈在第一波最窄，北侧投影只有约 20 像素。给安全瓣和场边倒计时各留一道间隔。
export function outerTide(wave: number, time: number, progress: number, flash: boolean) {
  const inner = skyRay.tide.waves[wave].outer;
  const width = roof.edge - inner;
  const scale = Math.min(1, width / 100);
  const margin = Math.min(14 + 9 * scale, width * 0.4);
  const spread = width - 2 * margin;
  const amplitude = Math.min(20, spread * 0.29);
  const travel = flash ? 1 - (1 - progress) ** 2 : 1 - smooth(progress);
  const radius = inner + margin + amplitude + (spread - 2 * amplitude) * travel;
  const angle = rotation(wave) + time * 0.15;
  const sparks = skyRay.tide.petals * 2;
  const count = sparks * 20;
  // 整数频率让电弧在首尾处闭合。两条轨迹共享相位，亮点始终贴着弧线。
  const path = Array.from({ length: count }, (_, i) => {
    const t = 2 * pi * i / count;
    const ripple = 0.5 * Math.sin(t * 61 + time * 8) + 0.32 * Math.sin(t * 37 - time * 11)
      + 0.18 * Math.sin(t * 13 + time * 5);
    const envelope = Math.min(1, 4 * Math.abs(Math.sin(t * sparks / 2)));
    return floorPoint(radius + amplitude * ripple * envelope, angle + t);
  });
  // 弧尾落后于主环，汇入每段电弧上的星点。窄环自动压缩拖尾。
  const length = (roof.edge - margin - radius) * 0.48;
  const tails = Array.from({ length: sparks }, (_, i) => {
    const head = angle + 2 * pi * i / sparks;
    return Array.from({ length: 13 }, (_, j) => {
      const t = j / 12;
      return floorPoint(radius + length * (1 - t * t), head - 0.46 * (1 - t));
    });
  });
  return { path, radius, tails, scale };
}

export function drawOuterTide(g: Ink, b: SkyRay) {
  const flash = b.action === "shock";
  const p = b.progress;
  const { path, tails, scale } = outerTide(b.wave, b.time, p, flash);
  const intensity = flash ? 1 - smooth(p) : 0.3 + 0.7 * p;
  const power = (flash ? 1 : 0.6) * intensity;
  const glow = scale * (flash ? 18 : 11);
  g.lineStyle(glow, 0xff8818, 0.62 * power).strokePoints(path, true);
  g.lineStyle(glow * 0.47, 0xffcf3b, 0.93 * intensity).strokePoints(path, true);
  g.lineStyle(Math.max(1.1, (flash ? 2.8 : 1.4) * scale), white, intensity).strokePoints(path, true);

  for (const tail of tails) {
    g.lineStyle(glow * 0.68, 0xffaa23, 0.55 * power).strokePoints(tail);
    g.lineStyle(2 * scale, 0xfff6b0, intensity).strokePoints(tail);
    glint(g, tail[tail.length - 1], scale * (5 + power * 7), 0xffaf2a, intensity);
  }
}
