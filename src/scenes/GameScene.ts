import Phaser from "phaser";
import config from "../config/game.json";
import type { HealthState, InputSnapshot } from "../core/contracts";
import { AudioManager } from "../core/AudioManager";
import { sounds } from "../core/assets";
import { GameEvents } from "../core/GameEvents";
import { InputManager } from "../core/InputManager";
import { TrainingDummy } from "../enemies/TrainingDummy";
import { TrainingRoom } from "../levels/TrainingRoom";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

export class GameScene extends Phaser.Scene {
  gameEvents!: GameEvents;
  player!: PlaceholderPlayer;
  weapon!: WeaponMount;
  targets: readonly TrainingDummy[] = [];
  collisionBodies: readonly (Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody)[] = [];
  inputSnapshot!: InputSnapshot;
  playerHealth: HealthState = { current: config.player.maxHealth, max: config.player.maxHealth };

  private inputManager!: InputManager;
  private paused = false;

  constructor() {
    super(sceneKeys.game);
  }

  create(): void {
    this.paused = false;
    this.playerHealth = { current: config.player.maxHealth, max: config.player.maxHealth };
    this.gameEvents = new GameEvents();
    const room = new TrainingRoom(this);
    this.player = new PlaceholderPlayer(this);
    this.weapon = new WeaponMount(this, config.player.weaponOffset);
    this.targets = config.dummy.positions.map((point, index) =>
      new TrainingDummy(this, this.gameEvents, `dummy-${index + 1}`, point));
    const solids = [...room.solids, ...this.targets.map((target) => target.collider)];
    this.physics.add.collider(this.player.collider, solids);
    this.collisionBodies = [this.player.body, ...solids.map(({ body }) => body as Phaser.Physics.Arcade.StaticBody)];

    const audio = new AudioManager(this);
    const offHit = this.gameEvents.on("target:damaged", () => audio.play(sounds.woodHit, config.audio.hitVolume));
    this.inputManager = new InputManager(this);
    this.inputSnapshot = this.inputManager.sample(this.player.position);
    this.syncVisuals();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offHit();
      this.inputManager.destroy();
      audio.destroy();
    });
    this.scene.launch(sceneKeys.ui, { gameplay: this });
  }

  update(): void {
    this.inputSnapshot = this.inputManager.sample(this.player.position);
    this.player.move(this.inputSnapshot);
    this.syncVisuals();
  }

  setPlayerHealth(health: HealthState): void {
    this.playerHealth = health;
    this.gameEvents.emit("player:health", health);
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.inputManager.reset();
    this.player.body.setVelocity(0);
    if (this.paused) this.scene.pause();
    else this.scene.resume();
    this.gameEvents.emit("pause:changed", this.paused);
  }

  restartTraining(): void {
    this.scene.stop(sceneKeys.ui);
    this.scene.restart();
  }

  private syncVisuals(): void {
    const { aim } = this.inputSnapshot;
    this.player.syncVisual(aim);
    this.weapon.update(this.player.position, aim, this.player.weaponGrip);
  }
}
