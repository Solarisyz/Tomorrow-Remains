import type { SchoolStage } from "../config/floatingSchool";
import { gardenCombat } from "../config/skyGarden";
import { RunState } from "./RunState";

// 地图编号与奖励阶段独立。花廊和教室只开门，不发奖励。
export const gardenRewards = [1, null, 2] as const;
export const schoolRewards = {
  entrance: null, corridor: 3, classroom: null, lab: 4, stable: null,
} as const satisfies Record<SchoolStage, number | null>;

export class ExpeditionRun extends RunState {
  constructor(readonly start: "garden" | "school" | "stable" = "garden", random = Math.random) {
    super(random, true);
    const extra = gardenCombat.health - this.stats.value.hp;
    this.stats.set("garden", { hp: extra });
    this.hp.resize(gardenCombat.health, Math.max(0, extra));
    // 直达入口从对应的阶段开始。免费初选不补发已跳过的清场奖励。
    if (start === "school") this.stage = schoolRewards.corridor;
    if (start === "stable") this.stage = schoolRewards.lab + 1;
  }

  end() {
    this.phase = "ended";
    this.resetEncounter();
    this.choices = [];
    this.attrs = [];
    this.stock = [];
    this.sold.clear();
  }
}
