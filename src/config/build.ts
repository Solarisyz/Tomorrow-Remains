import config from "./game.json";

export const skills = {
  dash: {
    name: "瞬影突进",
    tags: ["位移", "剑术"],
    cd: [5, 4],
    power: [1.5, 2],
    timing: [0.03, 0.18, 0.04],
    move: 0,
    distance: 180,
    width: 60,
    immune: 0.12,
    description: ["突进 180 · 150%", "突进 180 · 200%"],
  },
  spin: {
    name: "回旋斩",
    tags: ["范围", "剑术"],
    cd: [7, 7],
    power: [2.2, 2.7],
    timing: [0.1, 0.25, 0.2],
    move: 0.3,
    radius: [130, 150],
    push: 45,
    description: ["半径 130 · 220%", "半径 150 · 270%"],
  },
  wave: {
    name: "月牙剑气",
    tags: ["远程", "剑术"],
    cd: [4, 4],
    power: [1.6, 2],
    timing: [0.1, 0.05, 0.15],
    move: 0.2,
    reach: [360, 420],
    // 原始月牙图形的半宽、弓高、刃厚和展开距离，单位为世界像素。
    crescent: { scale: 1.5, half: 32.64, depth: 28, thickness: 14, start: 0.45, expand: 42 },
    speed: 600,
    description: ["穿透 360 · 160%", "穿透 420 · 200%"],
  },
  boost: {
    name: "超载模式",
    tags: ["增益"],
    cd: [18, 18],
    power: [0, 0],
    timing: [0, 0, 0],
    move: 1,
    seconds: [5, 7],
    add: { haste: 0.3, normal: 0.25 },
    description: ["攻速 +30% · 普攻 +25% · 5秒", "攻速 +30% · 普攻 +25% · 7秒"],
  },
} as const;
export type Skill = keyof typeof skills;
export const skillIds = Object.keys(skills) as Skill[];

export const attributes = {
  atk: ["攻击", 5],
  hp: ["生命上限", 25],
  def: ["防御", 15],
  speed: ["移速", config.player.moveSpeed * 0.1],
  haste: ["攻速", 0.15],
  crit: ["暴击率", 0.12],
  critical: ["暴击伤害", 0.35],
  cdr: ["冷却缩减", 0.1],
} as const;
export type Attribute = keyof typeof attributes;
export const goods = {
  small: ["小型修复剂 · 恢复 20", 30, { heal: 20 }],
  large: ["大型修复剂 · 恢复 45", 55, { heal: 45 }],
  attack: ["攻击模块 · 攻击 +3", 70, { atk: 3 }],
  life: ["生命模块 · 上限 +15", 70, { hp: 15 }],
  cooling: ["冷却模块 · 缩减 +7%", 80, { cdr: 0.07 }],
  chip: ["升级芯片 · 指定技能", 130, {}],
  ticket: ["技能抽取券", 130, {}],
} as const;
export type Good = keyof typeof goods;
export const coins = { clear: 30, reward: 100, elite: 20, refresh: 20 };

export const schoolEntryBuilds = {
  entrance: { overloadLevel: 1, hpBonus: 0, atk: 0, haste: 0 },
  stable: { overloadLevel: 2, hpBonus: 20, atk: attributes.atk[1], haste: attributes.haste[1] },
} as const;
export const schoolEntryGold = coins.clear + coins.reward;
