import { attributes, type Attribute } from "../config/build";
import { expeditionRankGain, maxRank, paths, type Path } from "../config/resonance";
import { schoolRewards } from "./ExpeditionRun";
import { RunState, type Equipped } from "./RunState";

function copySlot(slot?: Equipped): Equipped | undefined {
  return slot && { id: slot.id, level: slot.level, mutation: slot.mutation, total: 0, remaining: 0 };
}

// 商店只传递普通数据，金币、库存、报价和正在生效的增益不进入训练场。
export function loadout(run: RunState) {
  return {
    slots: run.slots.map(copySlot),
    ranks: { ...run.ranks },
    modifiers: run.stats.modifiers().filter(m => m.id !== "resonance" && m.seconds === undefined),
  };
}
export type Trial = { origin: string; build: ReturnType<typeof loadout> };
export const rankBudget = 1 + schoolRewards.lab * expeditionRankGain;
const rollModes = ["实战", "固定序列", "仅必暴", "全暴击"] as const;
const seed = 42;

export class TrainingRun extends RunState {
  private mode = 0;
  private seed = seed;

  get rollMode() { return rollModes[this.mode]; }
  cycleRollMode() {
    this.mode = (this.mode + 1) % rollModes.length;
    this.seed = seed;
  }

  // 只替换木桩伤害的随机输入。锋鸣终阶等必暴效果仍由战斗控制器决定。
  roll() {
    switch (this.rollMode) {
      case "实战": return Math.random();
      case "仅必暴": return 1 - Number.EPSILON;
      case "全暴击": return 0;
      case "固定序列":
        this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
        return this.seed / 4294967296;
    }
  }

  override resetEncounter() {
    super.resetEncounter();
    this.seed = seed;
  }

  private points: Partial<Record<Attribute, number>> = {};

  constructor(private readonly build?: Trial["build"]) {
    super(() => 0);
    this.phase = "battle";
    this.choices = [];
    this.restore();
  }

  restore() {
    this.resetEncounter();
    this.points = {};
    this.stats.set("training", {});
    const base = this.build;
    if (base) {
      for (const m of base.modifiers) this.stats.set(m.id, m.add, m.ratio);
      this.slots.splice(0, 2, ...base.slots.map(copySlot));
    } else {
      this.slots[0] = { id: "dash", level: 1, total: 0, remaining: 0 };
      this.slots[1] = { id: "spin", level: 1, total: 0, remaining: 0 };
    }
    this.setRanks(base?.ranks ?? { blade: 0, star: 0, shade: 0 });
    this.hp.resize(this.stats.value.hp, this.stats.value.hp);
  }

  get spent() { return paths.reduce((total,p) => total + this.ranks[p],0); }

  canAdjust(key: Attribute | Path, delta: 1 | -1) {
    if (key in attributes) {
      const stat = key as Attribute;
      const level = this.points[stat] ?? 0;
      if (delta < 0) return level > 0;
      return level < 8 && this.stats.preview({ [stat]: attributes[stat][1] })[stat] > this.stats.permanent()[stat];
    }
    const rank = this.ranks[key as Path];
    return delta < 0 ? rank > 0 : rank < maxRank && this.spent < rankBudget;
  }

  adjust(key: Attribute | Path, delta: 1 | -1) {
    if (!this.canAdjust(key,delta)) return;
    if (key in attributes) {
      const stat = key as Attribute;
      this.points[stat] = (this.points[stat] ?? 0) + delta;
      const keys = Object.keys(this.points) as Attribute[];
      this.stats.set("training", Object.fromEntries(keys.map(k => [k,(this.points[k] ?? 0) * attributes[k][1]])));
      this.hp.resize(this.stats.value.hp, this.stats.value.hp);
    } else {
      const path = key as Path;
      this.setRanks({ ...this.ranks, [path]: this.ranks[path] + delta });
    }
  }
}
