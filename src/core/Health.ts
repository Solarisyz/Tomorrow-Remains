import type { DamageRequest, DamageResult, HealthState } from "./contracts";

export class Health {
  private current: number;

  constructor(private max: number) {
    this.current = max;
  }

  get state(): HealthState {
    return { current: this.current, max: this.max };
  }

  resize(max: number, heal = 0) {
    if (!Number.isFinite(max) || max < 1 || !Number.isFinite(heal) || heal < 0) throw Error("无效生命值");
    this.max = max;
    if (this.current > 0) this.current = Math.min(max, this.current + heal);
  }

  takeDamage({ amount }: DamageRequest): DamageResult {
    const applied = Number.isFinite(amount) && amount > 0 ? Math.min(this.current, amount) : 0;
    this.current -= applied;
    return { applied, defeated: applied > 0 && this.current === 0, health: this.state };
  }
}
