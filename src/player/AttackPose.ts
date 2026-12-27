import { frameDirection } from "./Facing";
import type { Point } from "../core/contracts";

export interface AttackPose {
  column: number;
  /** 技能显示方向独立于控制器的锁定朝向。 */
  direction?: number;
  dash?: boolean;
  /** 动作重心的屏幕偏移，单位为世界像素，不移动碰撞体。 */
  shift?: Point;
  forward: number;
  lift: number;
  /** 侧向和斜下方向相对水平线的上扬角，单位为弧度。 */
  elevation?: number;
  /** 正面举剑时偏离竖直方向的角度，单位为弧度。 */
  frontTilt?: number;
}

const raised = { column: 3, forward: 6, lift: 0, elevation: Math.PI / 4 };

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

// 闪避后低身收剑，出刺时跨步提膝，收势接上挑起手。仅改变显示重心。
export function flashPose(elapsed: number, start: number, end: number, total: number): AttackPose | undefined {
  const wind = smooth(Math.min(1, elapsed / start));
  const swing = Math.max(0, Math.min(1, (elapsed - start) / (end - start)));
  const settle = smooth(Math.max(0, Math.min(1, (elapsed - end) / (total - end))));
  if (settle > 0.93) return;
  const reach = 1 - (1 - Math.min(1, swing * 2.5)) ** 3;
  return {
    column: elapsed < start || settle > 0.72 ? 0 : 1, dash: true,
    forward: (4 - 12 * wind + 28 * reach) * (1 - settle),
    lift: (-6 + 7 * reach + 6 * Math.sin(Math.PI * swing)) * (1 - settle),
  };
}

// 保留闪袭结束时的握剑姿势，借下一段前摇收回重心。破阵省略上挑，需从平刺抬剑。
export function fromFlash(from: AttackPose, to: AttackPose, wind: number, facing: Point): AttackPose {
  const t = smooth(Math.min(1, wind / 0.6));
  if (t === 1) return to;
  const frame = frameDirection(facing);
  const angle = frame === 1 || frame === 3 ? -Math.PI / 4 : 0;
  return {
    column: t < 0.36 ? from.column : t < 0.65 ? 1 : to.column,
    dash: t < 0.36,
    forward: from.forward + (to.forward - from.forward) * t,
    lift: from.lift + (to.lift - from.lift) * t,
    elevation: to.elevation === undefined ? undefined : angle + (to.elevation - angle) * t,
    frontTilt: (to.frontTilt ?? 0) * t,
  };
}

// 同一时间单位即可，训练营传秒，广场传毫秒。
export function attackPose(
  stage: number, elapsed: number, start: number, end: number, total: number, facing?: Point,
): AttackPose | undefined {
  if (!stage || elapsed >= total) return;
  const frame = facing ? frameDirection(facing) : -1;
  const diagonalDown = frame === 1 || frame === 3;
  const lateral = diagonalDown || frame === 0 || frame === 4;
  const wind = Math.min(1, elapsed / (start || 1));
  const swing = Math.min(1, Math.max(0, (elapsed - start) / (end - start)));
  const recovery = Math.max(0, (elapsed - end) / (total - end || 1));
  // 整个可接段窗口都保留上挑收势，避免慢输入时插入待机帧。
  if (lateral && stage === 2 && swing === 1) return raised;
  if (recovery >= 0.8 && !(diagonalDown && stage === 3)) return;

  const ease = smooth(swing);
  const settle = Math.max(0, 1 - recovery / 0.8);
  let column: number;
  let forward: number;
  let lift = 0;
  let elevation: number | undefined;

  if (stage === 1) {
    // 缩肩蓄力，出剑时迅速送出，短暂停住再收回。
    column = swing < 0.12 || recovery > 0.58 ? 0 : 1;
    const extension = 1 - (1 - Math.min(1, swing * 2.4)) ** 3;
    forward = (-6 * wind + 22 * extension) * settle;
  } else if (stage === 2) {
    column = wind < 0.3 ? 1 : swing < 0.23 ? 2 : swing < 0.52 ? 1 : 3;
    forward = (3 + 6 * ease) * settle;
    lift = 9 * Math.sin(Math.PI * (swing * 0.55 + recovery * 0.56));
    if (lateral) {
      const initial = diagonalDown ? -Math.PI / 4 : 0;
      elevation = initial + (raised.elevation - initial) * ease;
      forward = 3 + (raised.forward - 3) * ease;
      lift = 9 * Math.sin(Math.PI * swing) ** 2;
    }
  } else {
    column = wind < 0.32 ? 3 : swing < 0.34 ? 4 : swing < 0.6 ? 1 : recovery < 0.55 ? 5 : 2;
    forward = (-4 * wind + 18 * ease) * settle;
    lift = 6 * wind * (1 - ease);
    if (lateral) {
      // 蓄力时沿用上挑的末帧。切到落地帧时剑身已放平。
      const drawBack = smooth(wind);
      forward = (raised.forward - (raised.forward + 4) * drawBack + 18 * ease) * settle;
      lift = 6 * drawBack * (1 - ease);
      elevation = raised.elevation * (1 - smooth(Math.min(1, swing / 0.6)));
    }
  }
  if (lateral) return { column, forward, lift, elevation };
  // 举过头顶前将剑尖送至脸侧，下劈离开头顶后再回正。
  const tilt = stage === 2 ? smooth(Math.min(1, swing / 0.52))
    : stage === 3 ? 1 - smooth(Math.min(1, Math.max(0, (swing - 0.34) / 0.26))) : 0;
  return { column, forward, lift, elevation, frontTilt: tilt * Math.PI / 3 };
}

// 原图中的脚底中心与手心，按右、右下、下、上、右上排列。
const anchors = [
  [[111,221,92,115],[352,220,451,98],[582,218,606,204],[803,220,855,20],[1026,220,1032,18],[1259,220,1297,212]],
  [[126,453,83,348],[348,454,420,345],[581,443,586,428],[802,456,835,255],[1026,454,1035,254],[1263,455,1293,450]],
  [[111,1135,101,1033],[348,1133,430,1001],[574,1127,590,1118],[803,1137,833,943],[1027,1139,1032,944],[1255,1136,1301,1125]],
];
const edges = [0, 229, 480, 678, 919, 1136, 1374];
const rowBounds = [[0, 231], [231, 467], [924, 1145]];

// 正面和背面独立出剑，握点在身体纵轴附近。
const verticalAnchors = [
  [[176,408,127,207],[466,415,466,244],[752,401,754,390],[1041,408,1081,54],[1335,408,1336,51],[1631,405,1635,395]],
  [[178,850,258,647],[477,858,515,475],[752,850,754,822],[1045,850,1084,473],[1337,850,1340,485],[1631,850,1630,813]],
];
const verticalEdges = [0, 340, 602, 892, 1193, 1475, 1774];
const verticalRows = [[0, 438], [438, 887]];

export function attackFrame(direction: number, column: number) {
  const vertical = direction === 2 || direction === 6;
  const sheet = vertical ? verticalAnchors : anchors;
  const xs = vertical ? verticalEdges : edges;
  const row = [0, 1, 0, 1, 0, 2, 1, 2][direction];
  const [y, bottom] = (vertical ? verticalRows : rowBounds)[row];
  const flip = direction >= 3 && direction <= 5;
  const [footX, footY, handX, handY] = sheet[row][column];
  const x = xs[column];
  const width = xs[column + 1] - x, height = bottom - y;
  return {
    vertical, scale: vertical ? 0.225 : 0.42,
    key: row * 6 + column, flip, x, y, width, height,
    originX: (footX - x) / width, originY: (footY - y) / height,
    hand: { x: handX - x, y: handY - y },
  };
}
