import { skills } from "../config/build";
import config from "../config/game.json";
import type { CombatController } from "./CombatController";
import type { Hit } from "./DamageResolver";

export const cueVolumes = {
  thrust: 0.36, rise: 0.37, slam: 0.45,
  dash: 0.41, spin: 0.38, wave: 0.39, boost: 0.36, "boost-end": 0.22,
  dodge: 0.24, "perfect-dodge": 0.43, impact: 0.48, crush: 0.56, critical: 0.24,
  guard: 0.31, hurt: 0.36, woodHit: config.audio.hitVolume,
};
export type CombatCue = keyof typeof cueVolumes;
const swings = ["thrust", "rise", "slam"] as const;

// 跟随实际动作时间而非按键。暂停、顿帧和攻速变化都不会让声音提前触发。
export class CombatCues {
  private stage = 0;
  private cast?: number;
  private dodging = false;
  private boostRemaining = 0;
  private time = 0;
  private nextImpact = 0;
  private nextCritical = 0;

  constructor(private readonly play: (cue: CombatCue) => void) {}

  update(c: CombatController, dt: number) {
    this.time += dt;
    const { attack, comboIndex, dodgeDirection } = c;
    const { cast } = c.skills;
    // 给挥剑声留出短暂的起音，让峰值靠近攻击生效点。
    if (!attack) this.stage = 0;
    else if (this.stage !== comboIndex && c.elapsed >= attack.activeStart - 0.045) {
      this.stage = comboIndex;
      this.play(c.flashing ? "dash" : swings[comboIndex - 1]);
    }

    if (dodgeDirection && !this.dodging) this.play("dodge");
    this.dodging = !!dodgeDirection;
    if (!cast) this.cast = undefined;
    else if (cast.instance !== this.cast && cast.time >= skills[cast.id].timing[0]) {
      this.cast = cast.instance;
      const sound = { shield: "guard", gravity: "wave", counter: "rise", thunder: "slam" } as const;
      const id = cast.id;
      this.play(id === "shield" || id === "gravity" || id === "counter" || id === "thunder" ? sound[id] : id);
    }

    const remaining = c.run.stats.remaining("boost");
    if (remaining > 0 && !this.boostRemaining) this.play("boost");
    // 清场、死亡与切图会主动移除临时增益，只有自然到期才播放收束声。
    if (!remaining && this.boostRemaining > 0 && this.boostRemaining <= dt + 1e-9) this.play("boost-end");
    this.boostRemaining = remaining;
  }

  // 群攻只保留一层接触声。暴击独立限频，普通目标先结算也不会盖住暴击。
  contact(hit: Hit, training: boolean) {
    if (hit.kind === "enemy" || hit.applied <= 0) return;
    if (this.time >= this.nextImpact) {
      this.nextImpact = this.time + 0.085;
      if (training) this.play("woodHit");
      else if (hit.guarded || hit.absorbed > 0) this.play("guard");
      else this.play(hit.kind === "normal" && hit.segment === 3 ? "crush" : "impact");
    }
    if (hit.critical && this.time >= this.nextCritical) {
      this.nextCritical = this.time + 0.12;
      this.play("critical");
    }
  }

  counter() { this.play("guard"); }

  perfectDodge() {
    this.play("perfect-dodge");
  }

  received(hit: Hit) {
    if (hit.absorbed > 0) this.play("guard");
    if (hit.applied > 0) this.play("hurt");
  }
}
