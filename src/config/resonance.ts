import type { Skill } from "./build";

export const paths = ["blade", "star", "shade"] as const;
export type Path = typeof paths[number];
export type Ranks = Record<Path, number>;
export const maxRank = 4;
export const expeditionRankGain = 2;
export const rankSymbols = ["—", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ"];

// 正式出勤的三张开局卡各代表一条路线。后续换技能不撤销已获得的共鸣。
export const affinity: Record<Skill, Path> = {
  dash: "shade", spin: "blade", wave: "star", boost: "blade",
  gravity: "star", shield: "shade", counter: "shade", thunder: "star",
};

export const tuning = {
  quake: { power: 0.95, radius: 104, delay: 0.07, repeat: 0.24, haste: 0.18 },
  starlight: { duration: 4, bonus: 0.65, refund: 1.2, wave: 0.85 },
  aftercut: { power: 0.85, radius: 86, delay: 0.16, heal: 4, cooldown: 4, enhanced: 1.25, repeat: 0.34 },
};

const { quake, starlight, aftercut } = tuning;
const pct = (x: number) => Math.round(x * 100) + "%";

export const resonance = {
  blade: {
    name: "锋鸣", color: 0xffb76b, hint: "三段连击", tiers: [
      ["裂地", `下劈命中时，在首个命中点引发一次 ${pct(quake.power)} 范围震波。`],
      ["疾风", `攻击速度提高 ${pct(quake.haste)}，加快长剑三连和闪袭。`],
      ["余震", "裂地会在原处再震一次，每次震波都能独立命中。"],
      ["破晓", "第三段下劈必定暴击。震波仍按自身暴击率结算。"],
    ],
  },
  star: {
    name: "星流", color: 0x70dcff, hint: "技能接普攻", tiers: [
      ["引星", `施放技能后 ${starlight.duration} 秒内，下一段普攻伤害提高 ${pct(starlight.bonus)}。`],
      ["回路", `引星强化的普攻命中时，双槽冷却各减少 ${starlight.refund} 秒。每段一次。`],
      ["飞星", `引星强化的普攻同时发出一道 ${pct(starlight.wave)} 穿透剑气。`],
      ["双曜", "每次引星强化接下来的两段普攻。再次触发可刷新次数。"],
    ],
  },
  shade: {
    name: "掠影", color: 0xc9a2ff, hint: "闪避接剑", tiers: [
      ["留影", `闪袭命中后，在首个命中点追加一次 ${pct(aftercut.power)} 范围回斩。`],
      ["回生", `闪袭命中或完美闪避时回复 ${aftercut.heal} 生命，共享 ${aftercut.cooldown} 秒冷却。`],
      ["破镜", `回斩提高至 ${pct(aftercut.enhanced)}。完美闪避也会在脚下触发回斩。`],
      ["镜像", "每次回斩后，镜像会在同一位置再斩一次。"],
    ],
  },
} as const;

export const links = {
  rush: { pair: ["blade", "shade"], name: "破阵", text: "闪袭后跳过上挑，直接接下劈。" },
  cycle: { pair: ["blade", "star"], name: "流刃", text: "下劈命中也会触发引星。" },
  rewind: { pair: ["shade", "star"], name: "回闪", text: "完美闪避时，立刻回充冷却剩余最短的技能一次。" },
} as const;
export type Link = keyof typeof links;
export const linkIds = Object.keys(links) as Link[];

export function linked(ranks: Ranks, key: Link) {
  const [a, b] = links[key].pair;
  return ranks[a] > 0 && ranks[b] > 0 && ranks[a] + ranks[b] >= 3;
}

export function rankText(ranks: Ranks) {
  return paths.filter(p => ranks[p]).map(p => resonance[p].name + rankSymbols[ranks[p]]).join("  ");
}

export const reactionNames = { quake: "裂地", starlight: "飞星", aftercut: "回斩" };
