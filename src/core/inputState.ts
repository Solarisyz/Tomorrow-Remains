import { gameplayActions, type ButtonState, type GameplayAction, type Point } from "./contracts";

export function normalize(x: number, y: number, fallback: Point = { x: 0, y: 0 }): Point {
  const length = Math.hypot(x, y);
  return length > 0 ? { x: x / length, y: y / length } : fallback;
}

export class ActionButtons {
  private readonly held = new Set<GameplayAction>();
  private readonly pressed = new Set<GameplayAction>();
  private readonly released = new Set<GameplayAction>();

  set(action: GameplayAction, down: boolean): void {
    if (down === this.held.has(action)) return;
    if (down) {
      this.held.add(action);
      this.pressed.add(action);
    } else {
      this.held.delete(action);
      this.released.add(action);
    }
  }

  sample(): Readonly<Record<GameplayAction, ButtonState>> {
    const buttons = Object.fromEntries(gameplayActions.map((action) => [action, {
      held: this.held.has(action),
      pressed: this.pressed.has(action),
      released: this.released.has(action),
    }])) as Record<GameplayAction, ButtonState>;
    this.pressed.clear();
    this.released.clear();
    return buttons;
  }

  reset(): void {
    this.held.clear();
    this.pressed.clear();
    this.released.clear();
  }
}
