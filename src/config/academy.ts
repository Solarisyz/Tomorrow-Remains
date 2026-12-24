const scout = {
  kind: "scout", name: "巡检机", speed: 132, health: 48, damage: 12,
  reach: 53, windupMs: 530, recoveryMs: 780,
} as const;

const sentry = {
  kind: "sentry", name: "脉冲机", speed: 104, health: 72, damage: 18,
  reach: 306, windupMs: 690, recoveryMs: 970, beamLength: 525, beamWidth: 35,
} as const;

export type AcademyEnemyConfig = typeof scout | typeof sentry;

export const academy = {
  bounds: { x: 105, y: 165, width: 1070, height: 444 },
  spawn: { x: 640, y: 535 },
  entryMs: 950,
  playerDamageGraceMs: 500,
  attack: { damage: 24, range: 110, halfAngle: 0.92, windupMs: 78, activeMs: 112, recoveryMs: 172 },
  waves: [
    {
      enemy: scout,
      hint: "绕出橙色警戒圈，再回身挥剑",
      positions: [{ x: 490, y: 270 }, { x: 640, y: 237 }, { x: 790, y: 270 }],
    },
    {
      enemy: sentry,
      hint: "横移躲开锁定射线，利用充能间隙靠近",
      positions: [{ x: 286, y: 295 }, { x: 640, y: 239 }, { x: 994, y: 295 }],
    },
  ],
} as const;
