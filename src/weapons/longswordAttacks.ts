import { combatConfig } from "../config/combat";
import type { AttackData } from "../combat/CombatTypes";

const thrustBox = combatConfig.longswordBox;
// 上挑和下劈沿用突刺近边，长度变化只移动远边。
const near = thrustBox.centerOffset - thrustBox.length / 2;
const closeBox = {
  ...combatConfig.followUpBox,
  centerOffset: near + combatConfig.followUpBox.length / 2,
};

export const longswordAttacks: readonly AttackData[] = [
  {
    id: "thrust_1", displayName: "突刺",
    totalDuration: 0.48, activeStart: 0.12, activeEnd: 0.25,
    combo: [0.28, 0.48], cancel: [0.25, 0.48],
    damageMultiplier: 1, hitbox: thrustBox,
  },
  {
    id: "slash_2_rising", displayName: "上挑斩",
    totalDuration: 0.62, activeStart: 0.17, activeEnd: 0.33,
    combo: [0.39, 0.62], cancel: [0.35, 0.62],
    damageMultiplier: 1.25, hitbox: closeBox,
  },
  {
    id: "slash_3_heavy", displayName: "下劈",
    totalDuration: 0.82, activeStart: 0.28, activeEnd: 0.46,
    cancel: [0.55, 0.82],
    damageMultiplier: 1.8, hitbox: closeBox,
  },
];

// 闪避接剑占据第一段，沿用突刺范围，之后仍接上挑和下劈。
export const flashThrust: AttackData = {
  id: "flash_thrust", displayName: "闪袭",
  totalDuration: 0.36, activeStart: 0.065, activeEnd: 0.19,
  combo: [0.21, 0.36], cancel: [0.19, 0.36],
  damageMultiplier: 1.35, hitbox: thrustBox,
};

export function validateAttacks(attacks: readonly AttackData[]): void {
  if (!attacks.length) throw new Error("未配置武器动作");
  attacks.forEach((a, index) => {
    const check = (valid: boolean, field: string) => {
      if (!valid) throw new Error(`${a.id} 的${field}配置无效`);
    };
    const windowValid = ([start, end]: readonly number[]) =>
      start >= 0 && start <= end && end <= a.totalDuration;
    check(Number.isFinite(a.totalDuration) && a.totalDuration > 0, "总时长");
    check(windowValid([a.activeStart, a.activeEnd]) && a.activeStart < a.activeEnd, "生效窗口");
    check(windowValid(a.cancel), "取消窗口");
    check(index === attacks.length - 1 ? !a.combo : !!a.combo && windowValid(a.combo), "连招窗口");
    check(Number.isFinite(a.damageMultiplier) && a.damageMultiplier > 0, "伤害倍率");
    const { length, width, centerOffset } = a.hitbox;
    check(Number.isFinite(length) && length > 0, "判定长度");
    check(Number.isFinite(width) && width > 0, "判定宽度");
    check(Number.isFinite(centerOffset), "判定中心");
  });
}

validateAttacks(longswordAttacks);
validateAttacks([flashThrust, ...longswordAttacks.slice(1)]);
