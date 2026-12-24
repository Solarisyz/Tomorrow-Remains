import Phaser from "phaser";
import type { GameplayAction, InputSnapshot, Point } from "./contracts";
import { ActionButtons, normalize } from "./inputState";
import { skillKeys } from "./keyBindings";

const keyboardActions = {
  SPACE: "dodge",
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
  private hasPointer = false;
  private aim: Point = { x: 1, y: 0 };

  constructor(private readonly scene: Phaser.Scene) {
    const keyboard = scene.input.keyboard!;
    this.movement = {
      up: keyboard.addKey("W"),
      down: keyboard.addKey("S"),
      left: keyboard.addKey("A"),
      right: keyboard.addKey("D"),
    };
    this.keys = Object.values(this.movement);
    for (const [keyName, action] of Object.entries(keyboardActions)) {
      const key = keyboard.addKey(keyName);
      key.on("down", () => this.actions.set(action, true));
      key.on("up", () => this.actions.set(action, false));
      this.keys.push(key);
    }

    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.trackPointer, this);
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.pointerDown, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.pointerUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.pointerUp, this);
    scene.game.events.on(Phaser.Core.Events.BLUR, this.reset, this);
  }

  sample(origin: Point): InputSnapshot {
    const { up, down, left, right } = this.movement;
    const move = normalize(Number(right.isDown) - Number(left.isDown), Number(down.isDown) - Number(up.isDown));
    let pointerWorld: Point | null = null;
    if (this.hasPointer) {
      this.scene.input.activePointer.positionToCamera(this.scene.cameras.main, this.cameraPoint);
      pointerWorld = { x: this.cameraPoint.x, y: this.cameraPoint.y };
      this.aim = normalize(pointerWorld.x - origin.x, pointerWorld.y - origin.y, this.aim);
    }
    return { move, pointerWorld, aim: this.aim, buttons: this.actions.sample() };
  }

  reset(): void {
    for (const key of this.keys) key.reset();
    this.actions.reset();
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.trackPointer, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.pointerDown, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.pointerUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.pointerUp, this);
    this.scene.game.events.off(Phaser.Core.Events.BLUR, this.reset, this);
  }

  private trackPointer(): void {
    this.hasPointer = true;
  }

  private pointerDown(pointer: Phaser.Input.Pointer): void {
    this.trackPointer();
    const action = mouseActions[pointer.button];
    if (action) this.actions.set(action, true);
  }

  private pointerUp(pointer: Phaser.Input.Pointer): void {
    const action = mouseActions[pointer.button];
    if (action) this.actions.set(action, false);
  }
}
