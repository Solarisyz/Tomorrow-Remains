import { skills } from "../config/build";
import type { Point } from "../core/contracts";

const shape = skills.wave.crescent;

// travel 为剑尖之后的飞行距离，贴身横斩阶段沿用初始尺寸。
export function crescentScale(travel: number) {
  const progress = Math.min(1, Math.max(0, travel / shape.expand));
  return shape.scale * (shape.start + (1 - shape.start) * progress);
}

// t 是归一化横向坐标，0 为刃心，±1 为两端。纵向以最前端为零。
export function crescentEdge(t: number, scale: number, thickness = 0) {
  return -(shape.depth * t * t + thickness * (1 - t * t)) * scale;
}

export function crossesCrescent(
  origin: Point, aim: Point, target: Point, launch: number, from: number, to: number,
): boolean {
  const dx = target.x - origin.x, dy = target.y - origin.y;
  const forward = dx * aim.x + dy * aim.y;
  const side = Math.abs(dy * aim.x - dx * aim.y);
  const span = crescentSpan(side, launch, from, to);
  return !!span && forward >= span.back && forward <= span.front;
}

// 结算和调试轮廓读取相同的纵向区间。出生帧的后缘截在施法者中心。
export function crescentSpan(side: number, launch: number, from: number, to: number) {
  const endScale = crescentScale(to - launch);
  if (to <= from || side > shape.half * endScale) return;

  // 两条弧在固定横坐标上均向前推进。只从该横坐标首次进入展开范围时开始扫掠。
  const fraction = (side / (shape.half * shape.scale) - shape.start) / (1 - shape.start);
  const first = fraction <= 0 ? from : Math.max(from, launch + fraction * shape.expand);
  const startScale = crescentScale(first - launch);
  const back = first + crescentEdge(side / (shape.half * startScale), startScale, shape.thickness);
  const front = to + crescentEdge(side / (shape.half * endScale), endScale);
  return { back: Math.max(0, back), front };
}
