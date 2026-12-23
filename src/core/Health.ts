import type { DamageRequest, DamageResult, HealthState } from "./contracts";

export class Health {
  private current: number;

  constructor(private readonly max: number) {
    this.current = max;
  }

  get state(): HealthState {
    return { current: this.current, max: this.max };
  }

  takeDamage({ amount }: DamageRequest): DamageResult {
    const applied = Number.isFinite(amount) && amount > 0 ? Math.min(this.current, amount) : 0;
    this.current -= applied;
    return { applied, defeated: applied > 0 && this.current === 0, health: this.state };
  }
}
