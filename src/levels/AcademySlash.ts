import { academy } from "../config/academy";
import { longswordAttacks } from "../weapons/longswordAttacks";
import type { AttackData } from "../combat/CombatTypes";

// 首关仅覆盖动作节奏，命中、取消和连击由共享控制器执行。
const { windupMs, activeMs, recoveryMs } = academy.attack;
const activeEnd = (windupMs + activeMs) / 1000;
const totalDuration = activeEnd + recoveryMs / 1000;
export const academyAttacks: readonly AttackData[] = longswordAttacks.map((a) => ({
  ...a,
  activeStart: windupMs / 1000,
  activeEnd,
  totalDuration,
  combo: undefined,
  cancel: [activeEnd, totalDuration],
}));
