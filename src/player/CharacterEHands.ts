import type { Point } from "../core/contracts";

// 角色 E 八向待机图的手心坐标（相对每格左上角），从朝右开始顺时针排列。
const idleHands: readonly Point[] = [
  // 朝右时角色前伸的是左手，持剑的右手在画面左侧自然下垂。
  { x: 205, y: 309 }, { x: 355, y: 292 }, { x: 152, y: 287 }, { x: 169, y: 269 },
  { x: 190, y: 249 }, { x: 135, y: 269 }, { x: 359, y: 266 }, { x: 383, y: 268 },
];

// 跑步图五行依次为右、右下、下、上、右上。左侧方向镜像复用这三行。
export const characterERunRows: readonly number[] = [0, 1, 2, 1, 0, 4, 3, 4];
export const characterERunFrameCount = 6;

// 跑步原图每行的六个握点，单位为原图像素。
const runHands: readonly Point[][] = [
  [{ x: 192, y: 91 }, { x: 178, y: 114 }, { x: 196, y: 89 }, { x: 194, y: 87 }, { x: 188, y: 95 }, { x: 186, y: 91 }],
  [{ x: 185, y: 108 }, { x: 172, y: 119 }, { x: 170, y: 107 }, { x: 170, y: 111 }, { x: 173, y: 116 }, { x: 173, y: 95 }],
  [{ x: 117, y: 108 }, { x: 113, y: 116 }, { x: 97, y: 101 }, { x: 99, y: 99 }, { x: 96, y: 104 }, { x: 116, y: 99 }],
  [{ x: 160, y: 62 }, { x: 156, y: 78 }, { x: 155, y: 50 }, { x: 156, y: 60 }, { x: 155, y: 78 }, { x: 160, y: 52 }],
  [{ x: 186, y: 72 }, { x: 178, y: 84 }, { x: 172, y: 54 }, { x: 183, y: 63 }, { x: 166, y: 61 }, { x: 184, y: 63 }],
];

// 第 0 行同时用于朝右原图和朝左镜像图。原握点在镜像后的朝左帧是右手，在朝右帧却是左手；
// 朝右因此改用后摆的右拳，朝左镜像及其它方向继续使用原映射。
const rightFacingRunHands: readonly Point[] = [
  { x: 91, y: 102 }, { x: 100, y: 106 }, { x: 114, y: 110 },
  { x: 104, y: 114 }, { x: 104, y: 117 }, { x: 91, y: 101 },
];

export function characterEHand(direction: number, runStep?: number): Point {
  if (runStep === undefined) return idleHands[direction];
  if (direction === 0) return rightFacingRunHands[runStep];
  return runHands[characterERunRows[direction]][runStep];
}
