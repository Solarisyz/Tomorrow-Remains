import type { CombatController } from "../combat/CombatController";
import { goods, type Good } from "../config/build";
import { combatConfig } from "../config/combat";
import type { RunState } from "../upgrades/RunState";

type Slot = CombatController["skills"]["snapshot"][number];

export const seconds = (remaining: number) => Math.max(.1,remaining).toFixed(1) + "s";

export function slotDisplay(slot: Slot, available: boolean) {
  if (!slot) return { cooling: false, text: "—", dim: true };
  // 双闪还有可用次数时保留亮图，缩小下一次回充的倒计时。
  const cooling = !!slot.remaining && !slot.charges;
  const text = !cooling && !available ? "锁定" : slot.remaining ? seconds(slot.remaining) : "";
  return { cooling, text, dim: cooling || !available };
}

export function actionDisplay(c: CombatController) {
  const ready = !c.stunned && (c.state === "idle" || c.canCancel || c.skills.recovery);
  return {
    ready,
    dodgeProgress: c.dodgeDirection ? c.elapsed / combatConfig.dodgeDuration : Number(ready),
    canQueueSkill: ready || !!c.dodgeDirection,
  };
}

export function offerLabel(run: RunState, item: Good) {
  if (run.sold.has(item)) return "已售罄";
  if (run.gold < goods[item][1]) return "余额不足";
  if (run.available(item)) return item === "chip" || item === "ticket" ? "选择技能" : "购买";
  if (item === "chip") return "技能已满级";
  if (item === "cooling") return "冷却已达上限";
  if (item === "ticket") return "暂无可选技能";
  return "生命已满";
}
