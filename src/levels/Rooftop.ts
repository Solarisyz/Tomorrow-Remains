import type { Point } from "../core/contracts";
import { roof, skyRay } from "../config/skyRay";

const { center, perspective, projection } = roof;
const { tide } = skyRay;
export const spacing = 2 * Math.PI / tide.petals;
// 斜向与正向的四个安全瓣交替出现。
export const rotation = (wave: number) => wave % 2 === 0 ? spacing / 2 : 0;
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
export const angleTo = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
export const along = (a: Point, angle: number, length: number) =>
  ({ x: a.x + Math.cos(angle) * length, y: a.y + Math.sin(angle) * length });

// 将圆形地砖投影到关键帧。南侧间距略大，反向计算用于脚底判定。
export function floorPoint(r: number, angle: number): Point {
  const y = Math.sin(angle) * r;
  return { x: center.x + Math.cos(angle) * r, y: center.y + y * (projection + perspective * y) };
}

export function polar(p: Point) {
  const x = p.x - center.x;
  const dy = p.y - center.y;
  const y = 2 * dy / (projection + Math.sqrt(projection ** 2 + 4 * perspective * dy));
  return { r: Math.hypot(x, y), angle: x || y ? Math.atan2(y, x) : Math.PI / 2 };
}

export function constrain(p: Point, min = 0, max: number = roof.edge) {
  const { r, angle } = polar(p);
  return r < min || r > max ? floorPoint(r < min ? min : max, angle) : p;
}

export function safeInWave(p: Point, wave: number) {
  const { r, angle } = polar(p);
  const { inner, outer, halfAngle } = tide.waves[wave];
  const turn = angle - rotation(wave);
  return r >= inner && r <= outer && Math.abs(turn - Math.round(turn / spacing) * spacing) <= halfAngle;
}

// 直线截到护栏前，不用终点的径向投影改变掠击方向。
export function trackEnd(start: Point, heading: number, radius: number = roof.bossEdge, max: number = skyRay.rush.reach) {
  let min = 0;
  for (let i = 0; i < 14; i++) {
    const mid = (min + max) / 2;
    if (polar(along(start, heading, mid)).r <= radius) min = mid;
    else max = mid;
  }
  return along(start, heading, min);
}

export function closestOnSegment(from: Point, to: Point, p: Point): Point {
  const x = to.x - from.x, y = to.y - from.y;
  const t = Math.max(0, Math.min(1, ((p.x - from.x) * x + (p.y - from.y) * y) / (x*x + y*y || 1)));
  return { x: from.x + x*t, y: from.y + y*t };
}

export function crosses(from: Point, to: Point, p: Point, radius: number) {
  return distance(p, closestOnSegment(from, to, p)) <= radius;
}
