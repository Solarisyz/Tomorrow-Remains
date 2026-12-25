import { gameplayActions, type ButtonState, type GameplayAction, type Point } from "./contracts";

export function normalize(x: number, y: number, fallback: Point = { x: 0, y: 0 }): Point {
  const length = Math.hypot(x, y);
  return length > 0 ? { x: x / length, y: y / length } : fallback;
}

export const initialFacing: Point = { x: 0, y: -1 };

export function movementFacing(move: Point, previous: Point): Point {
  return move.x !== 0 || move.y !== 0 ? move : previous;
}

// 锁定真实世界方向。八向取整只用于人物动画。
export function actionFacing(origin: Point, point: Point | null, fallback: Point): Point {
  return point ? normalize(point.x - origin.x, point.y - origin.y, fallback) : fallback;
}

export class ActionButtons {
  private readonly held = new Map<GameplayAction, Set<string>>();
  private readonly pressed = new Set<GameplayAction>();
  private readonly released = new Set<GameplayAction>();

  set(action: GameplayAction, down: boolean, source: string = action): void {
    const sources = this.held.get(action) ?? new Set<string>();
    if (down === sources.has(source)) return;
    if (down) {
      sources.add(source);
      this.held.set(action, sources);
      this.pressed.add(action);
    } else {
      sources.delete(source);
      if (sources.size) return;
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
