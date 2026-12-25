import Phaser from "phaser";
import type { GameplayAction, InputSnapshot, Point } from "./contracts";
import { ActionButtons, initialFacing, movementFacing, normalize } from "./inputState";
import { skillKeys } from "./keyBindings";

const keyboardActions = {
  SPACE: "dodge",
  SHIFT: "dodge",
  [skillKeys[0]]: "skill1",
  [skillKeys[1]]: "skill2",
  [skillKeys[2]]: "skill3",
} as const;
const mouseActions: Readonly<Partial<Record<number, GameplayAction>>> = { 0: "attack", 2: "weaponSpecial" };

export class InputManager {
  private readonly actions = new ActionButtons();
  private readonly movement: Record<"up" | "down" | "left" | "right", Phaser.Input.Keyboard.Key>;
  private readonly keys: Phaser.Input.Keyboard.Key[];
  private readonly cameraPoint = new Phaser.Math.Vector2();
  private readonly arrows?: Phaser.Input.Keyboard.Key[];
  private actionPoints: NonNullable<InputSnapshot["actionPoints"]> = {};
  private aim: Point = initialFacing;

  constructor(private readonly scene: Phaser.Scene, training = false) {
    const keyboard = scene.input.keyboard!;
    this.movement = {
      up: keyboard.addKey("W"),
      down: keyboard.addKey("S"),
      left: keyboard.addKey("A"),
      right: keyboard.addKey("D"),
    };
    this.keys = Object.values(this.movement);
    if (training) {
      this.arrows = ["UP", "DOWN", "LEFT", "RIGHT"].map((name) => keyboard.addKey(name));
      this.keys.push(...this.arrows);
    }
    // 短按可能在两次场景更新之间完成，按下时也记录方向。
    for (const key of this.keys) key.on("down", this.readMovement, this);
    const bindings = training ? { ...keyboardActions, J: "attack" } as const : keyboardActions;
    for (const [keyName, action] of Object.entries(bindings)) {
      if (training && action === "skill3") continue;
      const key = keyboard.addKey(keyName);
      key.on("down", () => {
        if (action === "attack") this.actionPoints.attack = null;
        if (action === "skill1" || action === "skill2") this.actionPoints[action] = this.pointerPosition();
        this.actions.set(action, true, keyName);
      });
      key.on("up", () => this.actions.set(action, false, keyName));
      this.keys.push(key);
    }

    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.pointerDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.pointerUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.pointerUp, this);
    scene.game.events.on(Phaser.Core.Events.BLUR, this.reset, this);
  }

  private readMovement(): Point {
    const { up, down, left, right } = this.movement;
    const [u, d, l, r] = this.arrows ?? [];
    const move = normalize(
      Number(right.isDown || !!r?.isDown) - Number(left.isDown || !!l?.isDown),
      Number(down.isDown || !!d?.isDown) - Number(up.isDown || !!u?.isDown),
    );
    this.aim = movementFacing(move, this.aim);
    return move;
  }

  private pointerPosition(pointer = this.scene.input.activePointer): Point | null {
    if (!this.scene.input.manager.isOver || !pointer.event) return null;
    pointer.positionToCamera(this.scene.cameras.main, this.cameraPoint);
    return { x: this.cameraPoint.x, y: this.cameraPoint.y };
  }

  sample(_origin?: Point): InputSnapshot {
    const move = this.readMovement();
    const actionPoints = this.actionPoints;
    this.actionPoints = {};
    return { move, actionPoints, pointerWorld: this.pointerPosition(), aim: this.aim, buttons: this.actions.sample() };
  }

  reset(): void {
    for (const key of this.keys) key.reset();
    this.actionPoints = {};
    this.actions.reset();
  }

  destroy(): void {
    for (const key of this.keys) key.off("down", this.readMovement, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.pointerDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.pointerUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.pointerUp, this);
    this.scene.game.events.off(Phaser.Core.Events.BLUR, this.reset, this);
  }

  private pointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.button === 0) this.actionPoints.attack = this.pointerPosition(pointer);
    const action = mouseActions[pointer.button];
    if (action) this.actions.set(action, true);
  }

  private pointerUp(pointer: Phaser.Input.Pointer): void {
    const action = mouseActions[pointer.button];
    if (action) this.actions.set(action, false);
  }
}
