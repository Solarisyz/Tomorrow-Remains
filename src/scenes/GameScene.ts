import Phaser from "phaser";
import { CombatFeedback } from "../combat/CombatFeedback";
import { CombatController } from "../combat/CombatController";
import { combatConfig } from "../config/combat";
import config from "../config/game.json";
import type { HealthState, InputSnapshot } from "../core/contracts";
import { AudioManager } from "../core/AudioManager";
import { preloadTrainingCharacters, shionTextures, sounds, type PlayerCharacter } from "../core/assets";
import { GameEvents } from "../core/GameEvents";
import { InputManager } from "../core/InputManager";
import { TrainingDummy } from "../enemies/TrainingDummy";
import { TrainingRoom } from "../levels/TrainingRoom";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

export class GameScene extends Phaser.Scene {
  private feedback!: CombatFeedback;
  lastHit?: { damage: number; name: string };
  combat!: CombatController;
  gameEvents!: GameEvents;
  player!: PlaceholderPlayer;
  weapon!: WeaponMount;
  targets: readonly TrainingDummy[] = [];
  collisionBodies: readonly (Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody)[] = [];
  inputSnapshot!: InputSnapshot;
  playerHealth: HealthState = { current: config.player.maxHealth, max: config.player.maxHealth };

  private inputManager!: InputManager;
  private paused = false;
  private startingCharacter: PlayerCharacter = "rin";

  constructor() {
    super(sceneKeys.game);
  }

  preload(): void {
    preloadTrainingCharacters(this);
  }

  create(): void {
    this.paused = false;
    this.playerHealth = { current: config.player.maxHealth, max: config.player.maxHealth };
    this.lastHit = undefined;
    this.feedback = new CombatFeedback(this);
    this.combat = new CombatController();
    this.gameEvents = new GameEvents();
    const room = new TrainingRoom(this);
    this.player = new PlaceholderPlayer(this);
    this.player.character = this.startingCharacter;
    this.weapon = new WeaponMount(this, config.player.weaponOffset);
    this.targets = config.dummy.positions.map((point, index) =>
      new TrainingDummy(this, this.gameEvents, `dummy-${index + 1}`, point));
    const solids = [...room.solids, ...this.targets.map((target) => target.collider)];
    this.physics.add.collider(this.player.collider, solids);
    this.collisionBodies = [this.player.body, ...solids.map(({ body }) => body as Phaser.Physics.Arcade.StaticBody)];

    const audio = new AudioManager(this);
    const offHit = this.gameEvents.on("target:damaged", ({ targetId, result }) => {
      audio.play(sounds.woodHit, config.audio.hitVolume);
      const target = this.targets.find((item) => item.id === targetId);
      this.lastHit = { damage: result.applied, name: this.combat.attack?.displayName ?? "—" };
      if (target) this.feedback.hit(target.position, result.applied, this.combat.comboIndex === 3);
    });
    this.inputManager = new InputManager(this, true);
    const freeze = () => {
      if (!this.paused) this.togglePause();
    };
    this.game.events.on(Phaser.Core.Events.BLUR, freeze);
    this.game.events.on(Phaser.Core.Events.HIDDEN, freeze);
    this.inputSnapshot = this.inputManager.sample(this.player.position);
    this.feedback.update(0, this.combat, this.player, this.weapon);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, freeze);
      this.game.events.off(Phaser.Core.Events.HIDDEN, freeze);
      offHit();
      this.inputManager.destroy();
      audio.destroy();
    });
    this.scene.launch(sceneKeys.ui, { gameplay: this });
  }

  update(_time: number, delta: number): void {
    this.inputSnapshot = this.inputManager.sample(this.player.position);
    const dt = Math.min(delta / 1000, combatConfig.maxDelta);
    for (const target of this.targets) target.update(dt);
    // 闪避期间按实际物理步进计时，避免高刷新率下多走或少走一步。
    const world = this.physics.world;
    const combatDt = this.combat.dodgeDirection ? world.stepsLastFrame / world.fps : dt;
    this.combat.update(combatDt, this.inputSnapshot, this.player.position, this.targets);
    const dodge = this.combat.dodgeDirection;
    this.player.move(this.inputSnapshot, dodge ?? this.combat.facing, dodge, !!this.combat.attack);
    this.feedback.update(dt, this.combat, this.player, this.weapon);
  }

  resetTargets(): void {
    if (this.paused) return;
    this.targets.forEach((target) => target.reset());
    this.lastHit = undefined;
    this.feedback.reset();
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
    else {
      const direction = this.combat.dodgeDirection;
      if (direction) {
        const speed = config.player.moveSpeed * combatConfig.dodgeSpeedMultiplier;
        this.player.body.setVelocity(direction.x * speed, direction.y * speed);
      }
      this.scene.resume();
    }
    this.gameEvents.emit("pause:changed", this.paused);
  }

  restartTraining(): void {
    this.startingCharacter = this.player.character;
    this.scene.stop(sceneKeys.ui);
    this.scene.restart();
  }

  leaveTraining(): void {
    this.startingCharacter = "rin";
    this.scene.stop();
  }

  switchCharacter(): PlayerCharacter {
    if (this.paused || this.combat.attack || this.combat.dodgeDirection) return this.player.character;
    if (Object.values(shionTextures).every((key) => this.textures.exists(key))) {
      this.player.character = this.player.character === "rin" ? "shion" : "rin";
    }
    return this.player.character;
  }
}
