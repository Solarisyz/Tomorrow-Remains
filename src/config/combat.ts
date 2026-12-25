// 战斗时间用秒，距离用世界像素。
export const combatConfig = {
  dodgeDuration: 0.45,
  invulnerableTime: 0.25,
  attackMoveSpeedMultiplier: 1 / 5,
  dodgeSpeedMultiplier: 1.25,
  bufferTime: 0.25,
  // 秒、世界像素。击退先于硬直结束，留出屈膝恢复时间。
  hitStun: 0.28,
  knockbackDuration: 0.16,
  knockbackDistance: 36,
  enemyHit: {
    pushDuration: 0.10,
    hitStop: 0.033,
    finisherHitStop: 0.060,
    thrustDistance: 12,
    finisherStun: 0.16,
    skill: { distance: 12, stun: 0.16 },
  },
  longswordBox: { length: 120, width: 50, centerOffset: 90 },
  baseAttack: 24,
  maxDelta: 0.05,
};
