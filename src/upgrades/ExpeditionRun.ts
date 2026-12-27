import type { SchoolStage } from "../config/floatingSchool";
import { gardenCombat } from "../config/skyGarden";
import { expeditionRankGain } from "../config/resonance";
import { RunState } from "./RunState";

// 地图编号与奖励阶段独立。东侧入口、花廊和教室只开门，不发奖励。
export const gardenRewards = [null, null, 1] as const;
export const schoolRewards = {
  entrance: null, corridor: 2, classroom: null, lab: 3, stable: null,
} as const satisfies Record<SchoolStage, number | null>;

export class ExpeditionRun extends RunState {
  protected override readonly rankGain = expeditionRankGain;
  protected override readonly lastRewardStage = schoolRewards.lab;

  constructor(readonly start: "garden" | "school" | "stable" = "garden", random = Math.random) {
    super(random, true);
    const extra = gardenCombat.health - this.stats.value.hp;
    this.stats.set("garden", { hp: extra });
    this.hp.resize(gardenCombat.health, Math.max(0, extra));
    // 独立场景测试从对应阶段开始。免费初选不补发已跳过的清场奖励。
    if (start === "school") this.stage = schoolRewards.corridor;
    if (start === "stable") this.stage = schoolRewards.lab + 1;
  }

  end() {
    this.phase = "ended";
    this.resetEncounter();
    this.choices = [];
    this.rewards = [];
    this.stock = [];
    this.sold.clear();
  }
}
