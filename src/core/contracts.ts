export interface Point {
  readonly x: number;
  readonly y: number;
}

export const gameplayActions = ["attack", "weaponSpecial", "dodge", "skill1", "skill2", "skill3"] as const;
export type GameplayAction = typeof gameplayActions[number];

export interface ButtonState {
  readonly held: boolean;
  readonly pressed: boolean;
  readonly released: boolean;
}

export interface InputSnapshot {
  readonly move: Point;
  readonly pointerWorld: Point | null;
  /** 动作按下瞬间的世界坐标，null 表示按移动朝向（如训练营 J）。 */
  readonly actionPoints?: Partial<Record<"attack" | "skill1" | "skill2", Point | null>>;
  /** 最后一次非零移动方向，与鼠标世界坐标无关。 */
  readonly aim: Point;
  readonly buttons: Readonly<Record<GameplayAction, ButtonState>>;
}

export interface HealthState {
  readonly current: number;
  readonly max: number;
}

export interface DamageRequest {
  readonly amount: number;
  readonly sourceId?: string;
}

export interface DamageResult {
  /** 棱镜卫士本次实际举盾减伤，与数值护盾吸收分开。 */
  readonly guarded?: boolean;
  readonly applied: number;
  readonly defeated: boolean;
  readonly health: HealthState;
}

export interface Damageable {
  readonly id: string;
  readonly health: HealthState;
  takeDamage(request: DamageRequest): DamageResult;
}
