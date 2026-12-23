import type { DamageRequest, DamageResult, HealthState } from "./contracts";

interface GameEventMap {
  "player:health": HealthState;
  "target:damaged": { targetId: string; request: DamageRequest; result: DamageResult };
  "pause:changed": boolean;
}

export class GameEvents {
  private readonly target = new EventTarget();

  emit<K extends keyof GameEventMap>(event: K, detail: GameEventMap[K]): void {
    this.target.dispatchEvent(new CustomEvent(event, { detail }));
  }

  on<K extends keyof GameEventMap>(event: K, handler: (detail: GameEventMap[K]) => void): () => void {
    const listener = (message: Event) => handler((message as CustomEvent<GameEventMap[K]>).detail);
    this.target.addEventListener(event, listener);
    return () => this.target.removeEventListener(event, listener);
  }
}
