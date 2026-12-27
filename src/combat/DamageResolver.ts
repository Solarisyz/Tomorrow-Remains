import type { Damageable, DamageResult, Point } from "../core/contracts";
import type { Stats } from "../player/PlayerStats";

export interface Defense {
  def: number;
  reduction: number;
  shield: number;
  immune?: boolean;
}
export interface Strike {
  sourceId: string;
  instance: number;
  segment: number;
  kind: "normal" | "skill" | "enemy";
  multiplier: number;
  fixed?: number;
  stats?: Readonly<Stats>;
}
export type Hit = DamageResult &
  Pick<Strike, "sourceId" | "instance" | "segment" | "kind"> & {
    targetId: string;
    critical: boolean;
    absorbed: number;
  };

// 每个出招实例独立持有命中集合，弹道离开角色后仍沿用原实例。
export class DamageResolver {
  private serial = 0;
  last?: Hit;
  constructor(
    private readonly random = Math.random,
    private readonly notify?: (hit: Hit, position?: Point) => void,
  ) {}
  next() {
    return ++this.serial;
  }

  hit(
    strike: Strike,
    target: Damageable & { readonly position?: Point },
    seen: Set<string>,
    defense: Defense = { def: 0, reduction: 0, shield: 0 },
  ) {
    const { sourceId, instance, segment, kind, stats, multiplier, fixed = 0 } = strike;
    const key = [instance, segment, target.id].join("/");
    if (defense.immune || target.health.current <= 0 || seen.has(key)) return;
    const s = kind === "enemy" ? undefined : stats;
    if (kind !== "enemy" && !s) return;
    if (s && ![s.atk, s.crit, s.critical].every(Number.isFinite)) return;
    const raw = (s?.atk ?? 0) * multiplier + fixed;
    const bonus = s && kind !== "enemy" ? s.bonus + s[kind] : 0;
    if (
      ![raw, bonus, defense.def, defense.reduction, defense.shield, multiplier, fixed].every(Number.isFinite) ||
      raw <= 0 ||
      multiplier < 0 ||
      fixed < 0 ||
      defense.shield < 0 ||
      bonus <= -1
    )
      return;
    const critical = !!s && this.random() < s.crit;
    const amount = Math.round(
      ((raw * (1 + bonus) * (critical && s ? s.critical : 1) * 100) / (100 + Math.max(0, defense.def))) *
        (1 - Math.min(1, Math.max(0, defense.reduction))),
    );
    if (!Number.isFinite(amount)) return;
    seen.add(key);
    const absorbed = Math.min(amount, defense.shield);
    defense.shield -= absorbed;
    // 致命一击可能在 takeDamage 中销毁碰撞体，提前保存世界坐标。
    const point = target.position;
    const position = point && { x: point.x, y: point.y };
    const result =
      amount > absorbed
        ? target.takeDamage({ sourceId, amount: amount - absorbed })
        : { applied: 0, defeated: false, health: target.health };
    const hit = { ...result, sourceId, instance, segment, kind, targetId: target.id, critical, absorbed };
    this.last = hit;
    this.notify?.(hit, position);
    return hit;
  }
}
