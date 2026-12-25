import { combatConfig } from "../config/combat";
import type { Point } from "../core/contracts";
import { normalize } from "../core/inputState";
import { frameDirection } from "./Facing";

const ease = (value: number) => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

export function hitDirection(origin: Point, source: Point, fallback: Point) {
  return normalize(source.x - origin.x, source.y - origin.y, fallback);
}

// 对减速曲线在单个物理步内取差，最后不足一步时也不会多推。
export function knockbackSpeed(elapsed: number, dt: number) {
  const progress = (t: number) => 1 - Math.max(0, 1 - t / combatConfig.knockbackDuration) ** 2;
  return combatConfig.knockbackDistance * (progress(elapsed + dt) - progress(elapsed)) / dt;
}

// 物理击退之外仅保留小幅姿势偏移，避免收势时反向滑回。
export function hitPose(aim: Point, seconds: number) {
  const end = combatConfig.hitStun + 0.06;
  if (seconds >= end - 1e-9) return;
  const frame = frameDirection(aim);
  const recoil = 1 - (1 - Math.min(1, seconds / 0.105)) ** 3;
  const settle = ease((seconds - 0.115) / (end - 0.115));
  const weight = recoil * (1 - settle);
  const landing = Math.sin(settle * Math.PI);
  const column = seconds < 0.065 ? 0 : seconds < 0.205 ? 1 : 2;
  return {
    frame, column,
    dx: -aim.x * weight * 3,
    dy: -aim.y * weight * 3 - weight * 2 + landing * 3,
    weight, landing, recovery: ease((seconds - combatConfig.hitStun) / (end - combatConfig.hitStun)),
  };
}
export type HitPose = NonNullable<ReturnType<typeof hitPose>>;

// 图集按正面、右前、右侧、右后、背面排列，坐标依次为脚底支点与手心。
const anchors = [
  [[181,316,123,172],[494,316,402,177],[794,316,735,198]],
  [[177,631,137,489],[499,631,418,500],[788,631,768,522]],
  [[172,948,190,789],[491,948,429,807],[784,948,800,843]],
  [[175,1265,235,1073],[494,1265,443,1116],[786,1265,860,1146]],
  [[177,1593,249,1390],[467,1593,583,1361],[780,1593,884,1456]],
];
const xs = [0, 308, 650, 971], ys = [0, 324, 644, 961, 1279, 1619];

export function hitFrame(frame: number, column: number) {
  const row = [2, 1, 0, 1, 2, 3, 4, 3][frame];
  const [footX, footY, handX, handY] = anchors[row][column];
  const x = xs[column], y = ys[row];
  const width = xs[column + 1] - x, height = ys[row + 1] - y;
  return {
    key: String(row * 3 + column), x, y, width, height, flip: frame >= 3 && frame <= 5,
    originX: (footX - x) / width, originY: (footY - y) / height,
    hand: { x: handX - x, y: handY - y },
  };
}
