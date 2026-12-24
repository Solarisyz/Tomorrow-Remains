import type { Point } from "../core/contracts";

export const gardenGrid = { x: 118, y: 106, tileWidth: 58, tileHeight: 56 };
export const gardenCameraLagMs = 140;
export const gardenGroupWakeRange = 255;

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
  swordDamage: 32,
  swordReach: 112,
  swordHalfAngle: Math.PI * 0.38,
  swordWindupMs: 100,
  swordCycleMs: 380,
  dodgeSpeed: 650,
  dodgeDurationMs: 175,
  dodgeCooldownMs: 850,
  hitProtectionMs: 520,
  spawnWarningMs: 950,
  firstWarningMs: 2200,
  exitRadius: 29,
};

export const gardenMonsters = {
  d: { name: "浮游体", frame: "drifter", hp: 78, speed: 96, range: 54, radius: 61,
    windupMs: 620, recoveryMs: 800, damage: 9, color: 0xe58438, width: 49, height: 41 },
  s: { name: "晶爪兽", frame: "shardfang", hp: 112, speed: 144, range: 154, radius: 24,
    windupMs: 680, recoveryMs: 1050, damage: 15, color: 0xd75138, width: 46, height: 73 },
  b: { name: "鸣铃花", frame: "bellflower", hp: 145, speed: 74, range: 252, radius: 60,
    windupMs: 960, recoveryMs: 1400, damage: 12, color: 0xa449c8, width: 67, height: 75 },
} as const;

export const gardenLungeSpeed = 560;
export const gardenLungeReach = 208;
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
    ],
    entry: [7, 8],
    exit: [15, 1],
    waves: [
      // Both clusters start moving together during the tutorial.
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
