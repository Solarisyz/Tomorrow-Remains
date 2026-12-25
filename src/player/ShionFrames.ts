import type { Point } from "../core/contracts";
import { characterERunFrameCount } from "./CharacterEHands";

export const shionActionLayout = { size: 256, displaySize: 116, footX: 128, footY: 224 };

type Grip = readonly [x: number, y: number];

// 握点以每格左上角为原点，顺序与图集帧号一致。
const idle: readonly Grip[] = [
  [226, 301], [156, 287], [153, 286], [157, 254],
  [228, 295], [346, 249], [360, 270], [351, 286],
];

const run: readonly Grip[][] = [
  [[105, 130], [134, 142], [106, 122], [104, 131], [109, 130], [99, 117]],
  [[99, 116], [121, 141], [168, 124], [89, 108], [134, 146], [107, 124]],
  [[105, 124], [106, 131], [104, 114], [96, 121], [109, 124], [98, 122]],
  [[156, 111], [154, 110], [149, 111], [160, 111], [157, 113], [155, 111]],
  [[186, 89], [186, 93], [173, 82], [184, 80], [185, 91], [188, 80]],
];

// 使用原图上的另一只拳，随左向跑步帧镜像后仍在角色持剑侧。
const mirroredRun: Readonly<Partial<Record<number, readonly Grip[]>>> = {
  0: [[182, 112], [177, 121], [183, 95], [179, 110], [174, 117], [169, 99]],
  1: [[178, 120], [175, 121], [114, 138], [169, 123], [182, 121], [183, 126]],
  4: [[110, 126], [115, 132], [100, 122], [111, 114], [114, 140], [96, 119]],
};

const attack: readonly Grip[] = [
  [123, 138], [216, 101], [134, 207], [182, 41], [142, 39], [164, 211],
  [113, 128], [182, 105], [130, 216], [176, 40], [134, 34], [141, 203],
  [133, 129], [208, 79], [153, 206], [168, 31], [135, 29], [163, 208],
];

const verticalAttack: readonly Grip[] = [
  [83, 125], [121, 135], [128, 215], [158, 34], [130, 33], [131, 213],
  [176, 116], [168, 36], [131, 210], [156, 28], [127, 28], [128, 204],
];

export function shionIdleGrip(direction: number): Point {
  const [x, y] = idle[direction];
  return { x, y };
}

export function shionRunGrip(frame: number, flip: boolean): Point {
  const row = Math.floor(frame / characterERunFrameCount);
  const step = frame % characterERunFrameCount;
  const [x, y] = (flip ? mirroredRun[row] ?? run[row] : run[row])[step];
  return { x, y };
}

export function shionAttackGrip(vertical: boolean, frame: number): Point {
  const [x, y] = (vertical ? verticalAttack : attack)[frame];
  return { x, y };
}
