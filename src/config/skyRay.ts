// 距离为设计像素，时间为秒，角度为弧度，双值按阶段索引。
export const roof = {
  center: { x: 640, y: 280 }, inner: 120, middle: 290, third: 413,
  edge: 509, bossEdge: 438, projection: 0.56, perspective: 0.00015,
  player: { x: 640, y: 501 }, ray: { x: 640, y: 186 },
};

export const skyRay = {
  hp: 1680, body: 36, threshold: 0.6, grace: 1.05,
  swim: 87, step: 0.42, near: 163, sweepChance: 0.86,
  turn: { duration: 0.32, settle: 0.24 },
  skillRepeatLimit: 3,
  wing: {
    doubleChance: 0.62, lift: 0.17, warning: 0.34, secondLift: 0.15, secondWarning: 0.27,
    active: 0.18, recovery: 0.78, radius: [150, 212], arc: [1.64, 2.22], offset: 0.50, damage: 15,
  },
  rush: {
    farChance: 0.43, followChance: 0.44, windup: 0.94, speed: [710, 945],
    reach: 760, radius: 49, damage: 23, recovery: 1.12,
    fire: { radius: 30, lifetime: 2.4, fade: 0.68, damage: 9 },
  },
  fan: {
    windup: 0.95, open: 0.14, arc: [1.52, 2.16], count: [7, 9],
    speed: 326, radius: 16, damage: 14, recovery: 1.12,
  },
  pillar: { delay: 2.6, speed: 307, duration: 2.15, landing: 348, pushTime: 0.18 },
  tide: {
    petals: 4, flash: 0.24, damage: 19, recovery: 1.4,
    waves: [
      { inner: 356, outer: 460, halfAngle: 20 * Math.PI / 180, warning: 1.85 },
      { inner: 245, outer: 357, halfAngle: 20 * Math.PI / 180, warning: 1.42 },
      { inner: 114, outer: 270, halfAngle: 14 * Math.PI / 180, warning: 1.32 },
      { inner: 24, outer: 260, halfAngle: 30 * Math.PI / 180, warning: 1.12 },
    ],
  },
} as const;
