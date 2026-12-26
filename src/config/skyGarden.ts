import type { Point } from "../core/contracts";

export const gardenGrid = { x: 118, y: 106, tileWidth: 58, tileHeight: 56 };
export const gardenCameraLagMs = 140;
export const gardenAwareness = { noticeRange: 190, retainRange: 320, abandonMs: 1750 };
// 入场跑动的目标格、屏幕外起点偏移（像素）和时长（毫秒）。
export const gardenArrival = { stop: [7, 6], offscreenOffset: 115, runMs: 1450, skill: "wave" } as const;

export const gardenObstacles = {
  P: { hp: 48, color: 0x8eb171, frame: "flowers", width: 53, height: 54 },
  V: { hp: 64, color: 0x6fb3d3, frame: "vending", width: 36, height: 70 },
  C: { hp: 88, color: 0x66dce7, frame: "crystals", width: 51, height: 64 },
} as const;
export type GardenObstacleKind = keyof typeof gardenObstacles;

export function isGardenObstacle(tile: string): tile is GardenObstacleKind {
  return Object.hasOwn(gardenObstacles, tile);
}

export const gardenCombat = {
  health: 120,
  hitProtectionMs: 520,
  spawnWarningMs: 950,
  firstWarningMs: 2200,
  exitRadius: 29,
};

export const gardenMonsters = {
  d: { name: "浮游体", hp: 78, speed: 96, range: 55,
    windupMs: 550, recoveryMs: 750, damage: 9, color: 0xe58438 },
  s: { name: "晶爪兽", hp: 112, speed: 144, range: 154,
    windupMs: 680, recoveryMs: 1050, damage: 15, color: 0xd75138 },
  b: { name: "鸣铃花", hp: 145, speed: 74, range: 240,
    windupMs: 800, recoveryMs: 1400, damage: 12, color: 0xa449c8 },
  p: { name: "棱镜卫士", hp: 178, speed: 66, range: 112,
    windupMs: 860, recoveryMs: 1450, damage: 15, color: 0xcd821e },
} as const;

export const gardenMonsterBodySize = 24;
export const gardenMonsterAction = { hurtMs: 115, deathMs: 250 };
export const gardenMonsterSpacing = { radius: 38, crowdedDistance: 22, probe: 18, idleSpeed: 48 };
export const gardenMonsterTactics = {
  d: { standOff: 48, backOffBelow: 34 },
  s: { lineOffset: 56, laneRadius: 29, minCharge: 65 },
  b: { backOffBelow: 132, standOff: 172, approachAbove: 218, backOffMs: 730 },
} as const;
export const gardenGroupAttack = { windupGapMs: 240, releaseGapMs: 220 };
// 待机活动半径与步长使用世界像素，起停加速度使用世界像素/秒²。
export const gardenIdle = {
  initialWaitMs: [160, 880],
  settleMs: [360, 860],
  turnPauseMs: [240, 640],
  paceStep: [22, 46],
  acceleration: 190,
  profile: {
    d: { radius: 86, speedRatio: 0.45, restMs: [700, 1600], restChance: 0.22, paceChance: 0.30 },
    s: { radius: 98, speedRatio: 0.39, restMs: [720, 1700], restChance: 0.16, paceChance: 0.53 },
    b: { radius: 68, speedRatio: 0.42, restMs: [1140, 2450], restChance: 0.47, paceChance: 0.33 },
    p: { radius: 56, speedRatio: 0.35, restMs: [1250, 2500], restChance: 0.50, paceChance: 0.45 },
  },
} as const;
// 距离为世界像素，速度为世界像素/秒，命中半径以玩家物理中心为准。
export const gardenLunges = {
  d: { reach: 42, speed: 380, hitRadius: 22, windupGapMs: 145 },
  s: { reach: 208, speed: 560, hitRadius: 24, windupGapMs: 0 },
} as const;
export const gardenSpores = {
  count: 5, spacingDegrees: 14, reach: 310, speed: 270, radius: 6, hitRadius: 15,
  windupGapMs: 400, releaseMs: 120,
};
export const prismGuard = {
  shieldHalfAngle: 52, shieldDamageRatio: 0.42, turnMs: 330,
  reach: 116, halfWidth: 29, releaseMs: 130, windupGapMs: 900,
};
export type GardenMonsterKind = keyof typeof gardenMonsters;
export type Cell = readonly [column: number, row: number];
type Spawn = readonly [GardenMonsterKind, column: number, row: number];
type Wave = readonly (readonly Spawn[])[];
type GardenMap = {
  name: string;
  tiles: readonly string[];
  entry: Cell;
  exit: Cell;
  waves: readonly [Wave] | readonly [Wave, Wave];
};

// . white pavers, + glass flooring, ~ open air, W pool.
// P planter, V vending machine, and C crystal cluster can all be broken.
export const skyGardenMaps: readonly GardenMap[] = [
  {
    name: "东侧入口",
    tiles: [
      "~~~...........~~~~",
      "~..V............~~",
      "~................~",
      ".................~",
      ".................~",
      "..................",
      "~.................",
      "~.................",
      "~~~~~.....~~~~~~~~",
      "~~~~~~...~~~~~~~~~",
      "~~~~~~...~~~~~~~~~",
    ],
    entry: [7, 8],
    exit: [15, 1],
    waves: [
      // The clusters share the tutorial encounter once one of them spots the player.
      [
        [["d", 5, 4], ["d", 6, 4], ["d", 5, 5],
          ["d", 12, 4], ["d", 13, 4]],
      ],
      [
        [["d", 5, 4], ["d", 6, 4], ["s", 5, 5],
          ["d", 12, 4], ["d", 13, 4], ["s", 13, 5]],
      ],
    ],
  },
  {
    name: "悬空花廊",
    tiles: [
      "~~~++++++++++++++++~~~",
      "~....................~",
      "......................",
      "......................",
      "....WWWWWWWWWWWWWW....",
      "....WWWWWWWWWWWWWW....",
      "......................",
      "......................",
      "~.P..................~",
      "~~~++++++++++++++++~~~",
    ],
    entry: [1, 5],
    exit: [20, 4],
    waves: [
      [
        [["d", 5, 2], ["d", 6, 2], ["s", 5, 3]],
        [["s", 16, 2], ["b", 17, 2]],
        [["d", 13, 7], ["d", 14, 7], ["s", 15, 7], ["d", 14, 8], ["b", 15, 8]],
      ],
    ],
  },
  {
    name: "失重观测露台",
    tiles: [
      "~~~~~~~~+++...+++~~~~~~~~",
      "~~~~~~.............~~~~~~",
      "~~~...................~~~",
      "~.......................~",
      ".........................",
      ".........C...............",
      "...C.....................",
      ".........................",
      "~.....................P.~",
      "~~~.........+.........~~~",
      "~~~~~......+++......~~~~~",
      "~~~~~~~~++++.++++~~~~~~~~",
    ],
    entry: [12, 11],
    exit: [12, 0],
    waves: [
      [
        [["d", 4, 7], ["d", 5, 8], ["s", 6, 7], ["s", 6, 9], ["b", 4, 8],
          ["d", 8, 2], ["b", 6, 2]],
      ],
      [
        [["d", 18, 3], ["s", 17, 4], ["s", 19, 4], ["b", 18, 2], ["b", 19, 2], ["b", 20, 3],
          ["d", 19, 8], ["s", 20, 8]],
      ],
    ],
  },
];

export function gardenCellAt(point: Point): Cell {
  const { x, y, tileWidth, tileHeight } = gardenGrid;
  return [Math.floor((point.x - x) / tileWidth), Math.floor((point.y - y) / tileHeight)];
}

export function gardenCenter([column, row]: Cell): Point {
  const { x, y, tileWidth, tileHeight } = gardenGrid;
  return { x: x + (column + 0.5) * tileWidth, y: y + (row + 0.5) * tileHeight };
}

export function gardenWalkable(tiles: readonly string[], column: number, row: number): boolean {
  const tile = tiles[row]?.[column];
  return tile === "." || tile === "+";
}
