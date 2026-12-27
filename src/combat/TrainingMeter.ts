import type { Hit } from "./DamageResolver";
import { reactionNames } from "../config/resonance";

// 固定五秒窗口，按实际扣血统计。暂停不走时，命中停顿计入实战用时。
export class TrainingMeter {
  private time = 0;
  private recent: { time: number; amount: number }[] = [];
  private damage = 0;
  total = 0;
  hits = 0;
  critical = 0;
  normal = 0;
  skill = 0;
  echo = 0;
  peak = 0;
  previous?: { total: number; peak: number };

  get dps() { return this.damage / 5; }

  update(dt: number) {
    this.time += dt;
    while (this.recent.length && this.time - this.recent[0].time >= 5 - 1e-9) {
      this.damage -= this.recent.shift()!.amount;
    }
  }

  record({ applied, critical, kind, sourceId }: Hit) {
    if (!applied || kind === "enemy") return;
    this.recent.push({ time: this.time, amount: applied });
    this.damage += applied;
    this.total += applied;
    this.hits++;
    if (critical) this.critical++;
    if (kind === "normal") this.normal += applied;
    else if (Object.hasOwn(reactionNames,sourceId)) this.echo += applied;
    else this.skill += applied;
    this.peak = Math.max(this.peak, this.dps);
  }

  reset() {
    if (this.hits) this.previous = { total: this.total, peak: this.peak };
    this.recent = [];
    this.time = this.damage = this.total = this.hits = this.critical = 0;
    this.normal = this.skill = this.echo = this.peak = 0;
  }
}
