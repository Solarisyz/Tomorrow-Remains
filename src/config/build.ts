import config from "./game.json";

export type Level = 1 | 2 | 3;
export type Mutation = "a" | "b";
export const mutationChance = 0.75;

// 冷却、伤害系数与判定尺寸按 Lv.1–3 排列。时序为前摇、生效、后摇（秒）。
export const skills = {
  dash: {
    name: "瞬影突进", tags: ["位移", "剑术"],
    cd: [5, 4, 3.5], power: [1.5, 2, 2.5], timing: [0.03, 0.18, 0.04], move: 0,
    distance: 180, width: 60, echoDelay: 0.2, echoPower: 1.5,
    a: ["双闪", "储存两次突进，逐次恢复"], b: ["残影斩", "沿实际路径追加 150% 伤害"],
  },
  spin: {
    name: "回旋斩", tags: ["范围", "剑术"],
    cd: [7, 7, 6], power: [2.2, 2.7, 3.2], timing: [0.1, 0.25, 0.2], move: 0.3,
    radius: [130, 150, 170], wide: 230, push: 45, stun: 0.2, secondPower: 2,
    a: ["双轮", "追加一圈 200% 斩击"], b: ["环月", "半径 230，击退 45 并硬直 0.2 秒"],
  },
  wave: {
    name: "月牙剑气", tags: ["远程", "剑术"],
    cd: [4, 4, 3.5], power: [1.6, 2, 2.4], timing: [0.1, 0.05, 0.15], move: 0.2,
    reach: [360, 420, 480], speed: 600, spread: Math.PI / 6, explosionRadius: 75, explosionPower: 1,
    crescent: { scale: 1.5, half: 32.64, depth: 28, thickness: 14, start: 0.45, expand: 42 },
    a: ["三日月", "同时发射三道剑气，各自判定"], b: ["月爆", "每个命中点爆炸，额外造成 100% 伤害"],
  },
  boost: {
    name: "超载模式", tags: ["增益"],
    cd: [18, 18, 16], power: [0, 0, 0], timing: [0, 0, 0], move: 1,
    seconds: [5, 7, 9], add: { haste: 0.3, normal: 0.25 }, extend: 4, bladePower: 0.8,
    a: ["长燃", "持续时间额外增加 4 秒"], b: ["剑鸣", "超载期间每段普攻发射一道 80% 剑气"],
  },
  shield: {
    name: "能量护盾", tags: ["护盾"],
    cd: [12, 11, 10], power: [0, 0, 0], timing: [0.08, 0.12, 0.14], move: 1,
    seconds: [3, 4, 5], fraction: [0.25, 0.32, 0.4], radius: 150, burst: 2.5, heal: 0.02, interval: 1,
    a: ["碎晶", "限时内被击破时爆炸，造成 250% 伤害"], b: ["再生", "持盾每秒回复 2% 最大生命"],
  },
  gravity: {
    name: "重力领域", tags: ["范围", "远程"],
    cd: [10, 9, 8], power: [0.9, 1.2, 1.5], timing: [0.16, 0.1, 0.19], move: 0.2,
    radius: [120, 135, 150], range: 155, ticks: 3, interval: 0.45, pulse: 0.5, duration: 4, expose: 1.35, swordBonus: 0.15,
    a: ["坍缩", "首次吸附后追加三次 50% 脉冲"], b: ["失衡", "持续吸附 4 秒，领域内增伤 35%，剑术技能增伤 50%"],
  },
  counter: {
    name: "精准反击", tags: ["反击", "剑术"],
    cd: [6, 5.5, 5], power: [3, 3.6, 4.2], timing: [0, 0.35, 0.2], move: 0,
    radius: 170, heal: 0.1,
    a: ["应变", "成功格挡立即重置本技能冷却"], b: ["回生", "成功格挡回复 10% 最大生命"],
  },
  thunder: {
    name: "雷霆落刃", tags: ["范围", "远程", "剑术"],
    cd: [12, 11, 10], power: [3.5, 4.2, 5], timing: [0.3, 0.08, 0.22], move: 0,
    radius: [95, 105, 115], range: 185, interval: 0.22, ticks: 2, paralysis: 1, extra: 1.6, core: 55, corePower: 1.8,
    a: ["连雷", "追加两次 160% 落雷，三次全中麻痹 1 秒"], b: ["天罚", "中心 55 范围的伤害提高 80%"],
  },
} as const;
export type Skill = keyof typeof skills;
export const skillIds = Object.keys(skills) as Skill[];

export const skillIntro: Record<Skill,string> = {
  dash: "沿瞄准方向突进，贯穿沿途敌人",
  spin: "挥剑扫过身边的敌人",
  wave: "横斩发射一道穿透剑气",
  boost: "短时间强化普攻和攻速",
  shield: "形成吸收伤害的限时护盾",
  gravity: "将前方敌人拉向领域中心",
  thunder: "短暂蓄力后在前方降下落雷",
  counter: "在攻击命中前格挡并反击",
};

export function skillDescription(id: Skill, level: Level) {
  const n = level - 1;
  const damage = Math.round(skills[id].power[n] * 100) + "%";
  switch (id) {
    case "dash": return "突进 " + skills.dash.distance + " · " + damage;
    case "spin": return "半径 " + skills.spin.radius[n] + " · " + damage;
    case "wave": return "穿透 " + skills.wave.reach[n] + " · " + damage;
    case "boost": return "攻速 +30% · 普攻 +25% · " + skills.boost.seconds[n] + " 秒";
    case "shield": return "护盾 " + Math.round(skills.shield.fraction[n] * 100) + "% 最大生命 · " + skills.shield.seconds[n] + " 秒";
    case "gravity": return "吸附 · 半径 " + skills.gravity.radius[n] + " · " + damage;
    case "thunder": return "前方半径 " + skills[id].radius[n] + " · " + damage;
    case "counter": return "格挡 0.35 秒 · 成功反击 " + damage;
  }
}

export function skillName(slot: { id: Skill; mutation?: Mutation }) {
  const spec = skills[slot.id];
  return spec.name + (slot.mutation ? "·" + spec[slot.mutation][0] : "");
}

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
  chip: ["升级芯片 · 指定技能", 40, {}],
  ticket: ["技能抽取券", 60, {}],
} as const;
export type Good = keyof typeof goods;
export const coins = { clear: 40, reward: 60, elite: 20, refresh: 20 };

export const rewardWeights = { gold: 30, attribute: 30, skill: 22, resonance: 18 } as const;
