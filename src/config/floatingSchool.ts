import stableNodeArt from "../../art/reference/rooftop-intro/stable-node-map.png";
import entranceArt from "../assets/levels/floating-school-entrance.png";
import corridorArt from "../assets/levels/floating-school-corridor.png";
import classroomArt from "../assets/levels/floating-school-classroom.png";
import labArt from "../assets/levels/floating-school-lab-closed.png";
import labRiftArt from "../assets/levels/floating-school-lab-teleporter.png";
import type { Point } from "../core/contracts";
import type { GardenMonsterKind } from "./skyGarden";

export type SchoolStage = "entrance" | "corridor" | "classroom" | "lab" | "stable";
export type SchoolBounds = readonly [left: number, top: number, right: number, bottom: number];
type SchoolSpawn = readonly [kind: GardenMonsterKind, x: number, y: number];
export type SchoolWave = readonly (readonly SchoolSpawn[])[];
type Waypoint = Point & { name?: string; action?: string };
type SchoolMap = {
  name: string;
  section: string;
  texture: string;
  url: string;
  rift?: { texture: string; url: string };
  spawn: Point;
  bounds: SchoolBounds;
  barriers: readonly SchoolBounds[];
  waves?: readonly [SchoolWave] | readonly [SchoolWave, SchoolWave];
  rest?: Waypoint;
  goal?: Waypoint;
  exit?: Waypoint;
  next?: SchoolStage;
};

export const schoolInteractionKey = "F";
export const schoolInteractionRadius = 48;

// 以 1280 × 720 画布像素标注地面轮廓、角色脚下的出生点和交互点。
export const floatingSchool: Record<SchoolStage, SchoolMap> = {
  entrance: {
    name: "悬浮教学楼入口", section: "第一章    ·    过渡区域",
    texture: "floating-school-entrance", url: entranceArt,
    spawn: { x: 640, y: 650 },
    bounds: [116, 257, 1168, 720],
    barriers: [[116, 542, 567, 720], [713, 542, 1168, 720], [253, 257, 481, 303]],
    goal: { x: 366, y: 329, name: "休息站", action: "使用休息站" },
  },
  corridor: {
    name: "断裂走廊", section: "错位的教学楼    1 / 3",
    texture: "floating-school-corridor", url: corridorArt,
    spawn: { x: 244, y: 278 },
    bounds: [96, 211, 1180, 610],
    // 北侧断口不可通行，南侧玻璃栏杆外的步道连通两翼。
    barriers: [
      [152, 211, 348, 232],
      [450, 211, 784, 266], [428, 266, 805, 309],
      [379, 309, 845, 349], [350, 349, 879, 424],
      [371, 424, 864, 455], [401, 455, 852, 504],
    ],
    goal: { x: 1035, y: 245, name: "教室入口", action: "进入失重教室" },
    next: "classroom",
    waves: [
      [[["d", 265, 387], ["d", 197, 456], ["s", 298, 468]], [["d", 650, 558], ["b", 955, 548]]],
      [[["d", 772, 565], ["d", 900, 564]], [["s", 1023, 371], ["b", 1108, 282]]],
    ],
  },
  classroom: {
    name: "失重教室", section: "错位的教学楼    2 / 3",
    texture: "floating-school-classroom", url: classroomArt,
    spawn: { x: 120, y: 548 },
    bounds: [45, 216, 1235, 647],
    barriers: [[45, 216, 106, 247], [542, 622, 733, 647]],
    goal: { x: 1176, y: 244, name: "实验区入口", action: "前往晶化实验区" },
    next: "lab",
    waves: [[
      [["d", 265, 331], ["d", 352, 309], ["s", 389, 404]],
      [["d", 640, 503], ["b", 692, 364], ["s", 759, 474]],
      [["p", 1032, 365], ["b", 1104, 278], ["d", 1049, 478]],
    ]],
  },
  stable: {
    name: "稳定区", section: "教学楼上层维护平台",
    texture: "stable-node-map", url: stableNodeArt,
    spawn: { x: 177, y: 550 },
    rest: { x: 1080, y: 587, name: "休息站", action: "打开整备商店" },
    goal: { x: 572, y: 270, action: "恢复通讯" },
    exit: { x: 990, y: 252, name: "天台入口", action: "登上天台" },
    bounds: [145, 137, 1210, 629],
    barriers: [
      [145, 137, 891, 194], [1095, 137, 1210, 194],
      [468, 190, 670, 239], [1016, 405, 1210, 553],
      [1146, 194, 1210, 261], [1165, 261, 1210, 321],
      [1187, 321, 1210, 405], [1188, 553, 1210, 629],
    ],
  },
  lab: {
    name: "晶化实验区", section: "错位的教学楼    3 / 3",
    texture: "floating-school-lab", url: labArt,
    rift: { texture: "floating-school-lab-rift", url: labRiftArt },
    spawn: { x: 162, y: 248 },
    bounds: [114, 212, 1192, 623],
    barriers: [[990, 212, 1192, 237], [1030, 302, 1124, 330]],
    // 锚点在台座正前方，与传送台和背后的裂隙同轴。
    goal: { x: 1077, y: 350, action: "传送至稳定区" },
    next: "stable",
    waves: [
      [[["d", 344, 393], ["d", 477, 301], ["s", 460, 443]], [["b", 761, 528], ["d", 675, 545], ["s", 579, 565]]],
      [[["p", 931, 377], ["d", 1022, 408], ["s", 1018, 524], ["b", 1054, 286]],
        [["p", 710, 523], ["d", 673, 573], ["b", 520, 544]]],
    ],
  },
};
