import type Phaser from "phaser";
import { reactionNames } from "../config/resonance";
import { skills } from "../config/build";
import type { Point } from "../core/contracts";
import { waveHeight } from "../player/SkillPose";
import { crescentScale, crescentSpan } from "../skills/CrescentShape";
import type { SkillArea } from "../skills/SkillController";

type Ink = Phaser.GameObjects.Graphics;
const green = 0x51ff91;
const gold = 0xffd65c;

function capsule({ from, to, radius }: Extract<SkillArea, { id: "dash" }>) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const points: Point[] = [];
  for (const center of [to, from]) {
    const base = angle + (center === to ? -1 : 1) * Math.PI / 2;
    for (let i = 0; i <= 24; i++) {
      const a = base + i * Math.PI / 24;
      points.push({ x: center.x + radius * Math.cos(a), y: center.y + radius * Math.sin(a) });
    }
  }
  return points;
}

function waveOutline(area: Extract<SkillArea, { id: "wave" }>) {
  const { origin, aim, launch, from, to } = area;
  const half = skills.wave.crescent.half * crescentScale(to - launch);
  const outer: Point[] = [], inner: Point[] = [];
  for (let i = -48; i <= 48; i++) {
    const side = half * (i / 48);
    const span = crescentSpan(Math.abs(side), launch, from, to);
    if (!span || span.front < span.back) continue;
    const point = (d: number) => ({
      x: origin.x + d * aim.x - side * aim.y,
      y: origin.y + d * aim.y + side * aim.x,
    });
    outer.push(point(span.front));
    inner.push(point(span.back));
  }
  return { points: outer.concat(inner.reverse()), width: 2 * half };
}

function outline(g: Ink, points: Point[]) {
  g.fillStyle(green, 0.13).fillPoints(points, true).lineStyle(2, green).strokePoints(points, true);
}

export function drawSkillRange(g: Ink, area: SkillArea) {
  if ("center" in area) {
    const { center: { x, y }, radius } = area;
    g.fillStyle(green, 0.09).fillCircle(x, y, radius).lineStyle(2, green).strokeCircle(x, y, radius);
    return `${area.id === "explosion" ? "月爆" : area.id === "quake" || area.id === "aftercut" ? reactionNames[area.id] : skills[area.id].name} · 半径 ${radius} px`;
  }
  if (area.id === "dash") {
    outline(g, capsule(area));
    g.fillStyle(green).fillCircle(area.from.x, area.from.y, 2).fillCircle(area.to.x, area.to.y, 2);
    return `瞬影突进 · 宽 ${area.radius * 2} px`;
  }
  const { points, width } = waveOutline(area);
  outline(g, points);
  // 金线将同一判定投影到剑尖高度，方便区分视觉高度差和实际范围差。
  g.lineStyle(1.5, gold).strokePoints(points.map(({ x, y }) => ({ x, y: y - waveHeight })), true);
  const name = area.variant === "starlight" ? reactionNames.starlight : area.variant === "boost" ? skills.boost.b[0] : skills.wave.name;
  return `${name} · 宽 ${width.toFixed(1)} px`;
}
