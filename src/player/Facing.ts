import type { Point } from "../core/contracts";

const step = Math.PI / 4;

// 只用于取帧、镜像和遮挡。余角保留给剑身及动作特效。
export function sector(angle: number) {
  return (Math.round(angle / step) % 8 + 8) % 8;
}

export function frameDirection(aim: Point) {
  return sector(Math.atan2(aim.y, aim.x));
}

export function angleOffset(angle: number) {
  return angle - Math.round(angle / step) * step;
}

export function behindPlayer(aim: Point) {
  return frameDirection(aim) >= 5;
}
