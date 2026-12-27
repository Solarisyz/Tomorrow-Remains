import { linked, tuning } from "../config/resonance";
import type { Point } from "../core/contracts";
import type { SkillZones } from "../skills/SkillZones";
import type { Equipped, RunState } from "../upgrades/RunState";

// 自然流逝、回路和回闪走同一条回充路径，双闪补回一层后保留下一层的进度。
export function recharge(slot: Equipped, dt: number) {
  if (!slot.remaining) return;
  slot.remaining -= dt;
  if (slot.remaining < 1e-9 && slot.charges !== undefined) {
    slot.charges++;
    if (slot.charges < 2) slot.remaining += slot.total;
    if (slot.remaining < 1e-9) slot.charges = 2;
  }
  if (slot.remaining < 1e-9) slot.remaining = 0;
}

// 只由主动施法、完美闪避和真实普攻驱动，追加的攻击不会递归触发。
export class ResonanceEffects {
  charges = 0;
  remaining = 0;
  healCooldown = 0;
  notice = "";
  noticeTime = 0;
  private lastHit?: number;

  constructor(private readonly run: RunState, private readonly zones: SkillZones) {}

  reset() {
    this.charges = this.remaining = this.healCooldown = this.noticeTime = 0;
    this.lastHit = undefined;
  }

  advance(dt: number) {
    this.remaining = Math.max(0, this.remaining - dt);
    this.healCooldown = Math.max(0, this.healCooldown - dt);
    this.noticeTime = Math.max(0, this.noticeTime - dt);
    if (this.remaining < 1e-9) this.charges = 0;
  }

  charge() {
    const { star } = this.run.ranks;
    if (!star) return;
    this.charges = star >= 4 ? 2 : 1;
    this.remaining = tuning.starlight.duration;
  }

  consume() {
    if (!this.charges) return false;
    if (--this.charges === 0) this.remaining = 0;
    return true;
  }

  private announce(text: string) {
    this.notice = this.noticeTime > 0.66 ? this.notice + " · " + text : text;
    this.noticeTime = 0.75;
  }

  private heal() {
    const { hp, ranks } = this.run;
    const { current, max } = hp.state;
    if (ranks.shade < 2 || this.healCooldown > 1e-9 || current >= max || !current) return;
    hp.resize(max, tuning.aftercut.heal);
    this.healCooldown = tuning.aftercut.cooldown;
    this.announce("回生 +" + (hp.state.current - current));
  }

  private pulse(id: "quake" | "aftercut", point: Point) {
    const { blade, shade } = this.run.ranks;
    const { radius, power, delay, repeat } = tuning[id];
    const pulse = { id, center: { ...point }, radius, delay,
      power: id === "aftercut" && shade >= 3 ? tuning.aftercut.enhanced : power };
    this.zones.pending.push(pulse);
    if (id === "quake" ? blade >= 3 : shade >= 4) {
      this.zones.pending.push({ ...pulse, delay: repeat });
    }
  }

  perfect(origin: Point) {
    this.heal();
    if (this.run.ranks.shade >= 3) this.pulse("aftercut", origin);
    if (!linked(this.run.ranks, "rewind")) return;
    let best: Equipped | undefined;
    for (const s of this.run.slots) {
      if (s?.remaining && (!best || s.remaining < best.remaining)) best = s;
    }
    if (best) {
      recharge(best, best.remaining);
      this.announce("回闪 · " + (this.run.slots[0] === best ? "Q" : "E") + " 就绪");
    }
  }

  contact(instance: number, point: Point, stage: number, flash: boolean, charged: boolean) {
    if (this.lastHit === instance) return;
    this.lastHit = instance;
    const { ranks, slots } = this.run;
    if (charged && ranks.star >= 2) {
      for (const slot of slots) if (slot) recharge(slot, tuning.starlight.refund);
      this.announce("回路 −" + tuning.starlight.refund + "s");
    }
    if (flash && ranks.shade) {
      this.pulse("aftercut", point);
      this.heal();
    }
    if (stage === 3 && ranks.blade) {
      this.pulse("quake", point);
      if (linked(ranks, "cycle")) {
        this.charge();
        this.announce("流刃");
      }
    }
  }
}
