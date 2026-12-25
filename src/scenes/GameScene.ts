import Phaser from "phaser";
import { skills, type Skill } from "../config/build";
import { CombatView } from "../combat/CombatView";
import { DamageResolver } from "../combat/DamageResolver";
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
import { waveLaunchDistance } from "../player/SkillPose";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

export class GameScene extends Phaser.Scene {
  private view!: CombatView;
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

    this.combat = new CombatController(undefined,undefined,new DamageResolver(Math.random, hit => {
      this.events.emit("combat:hit", hit);
      this.view.hitStop.request(hit);
    }));
    this.combat.skills.enableRangeDebug();
    this.view = new CombatView(this,this.combat,true);
    // 训练营的默认技能固定，避免正式关卡的随机候选排除突进。
    const { run } = this.combat;
    run.choices = ["dash"];
    run.choose(run.offerId, { id: "dash" });
    this.view.trainingSkill(1,1);
    const select = (e: KeyboardEvent) => {
      if (!this.paused && /^[1-8]$/.test(e.key) && !e.repeat) this.view.trainingSkill((+e.key-1)%4,+e.key>4?1:0);
    };
    this.input.keyboard!.on("keydown",select);
    this.events.once("shutdown",()=>this.input.keyboard!.off("keydown",select));
    this.gameEvents = new GameEvents();
    const room = new TrainingRoom(this);
    this.player = new PlaceholderPlayer(this);
    this.player.character = this.startingCharacter;
    this.combat.skills.waveLaunch = aim => waveLaunchDistance(aim, this.player.character);
    this.weapon = new WeaponMount(this, config.player.weaponOffset);
    this.targets = config.dummy.positions.map((point, index) =>
      new TrainingDummy(this, this.gameEvents, `dummy-${index + 1}`, point));
    const solids = [...room.solids, ...this.targets.map((target) => target.collider)];
    this.physics.add.collider(this.player.collider, solids);
    this.collisionBodies = [this.player.body, ...solids.map(({ body }) => body as Phaser.Physics.Arcade.StaticBody)];

    const audio = new AudioManager(this);
    const offHit = this.gameEvents.on("target:damaged", ({ targetId, request, result }) => {
      audio.play(sounds.woodHit, config.audio.hitVolume);
      const target = this.targets.find((item) => item.id === targetId);
      this.lastHit = { damage: result.applied, name: skills[request.sourceId as Skill]?.name ?? this.combat.attack?.displayName ?? "—" };
      if (target) this.view.feedback.hit(target.position, result.applied, this.combat.comboIndex === 3);
    });
    this.inputManager = new InputManager(this, true);
    const freeze = () => {
      if (!this.paused) this.togglePause();
    };
    this.game.events.on(Phaser.Core.Events.BLUR, freeze);
    this.game.events.on(Phaser.Core.Events.HIDDEN, freeze);
    this.inputSnapshot = this.inputManager.sample(this.player.position);
    this.combat.skills.blocked = p => !this.physics.world.bounds.contains(p.x,p.y)
      || room.solids.some(s=>s.getBounds().contains(p.x,p.y));
    this.view.render(this.player, this.weapon, this.inputSnapshot);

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
    if (this.view.hitStop.frozen) return;
    this.inputSnapshot = this.inputManager.sample(this.player.position);
    const dt = Math.min(delta / 1000, combatConfig.maxDelta);
    for (const target of this.targets) target.update(dt);
    // 闪避期间按实际物理步进计时，避免高刷新率下多走或少走一步。
    const world = this.physics.world;
    const combatDt = this.combat.dodgeDirection || this.combat.skills.cast?.id === "dash" ? world.stepsLastFrame / world.fps : dt;
    this.combat.update(combatDt, this.inputSnapshot, this.player.position, this.targets);
    this.view.render(this.player, this.weapon, this.inputSnapshot, dt);
  }

  resetTargets(): void {
    if (this.paused) return;
    this.targets.forEach((target) => target.reset());
    this.lastHit = undefined;
    this.view.hitStop.reset();
    this.view.feedback.reset();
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
        const speed = this.combat.run.stats.value.speed * combatConfig.dodgeSpeedMultiplier;
        this.player.body.setVelocity(direction.x * speed, direction.y * speed);
      }
      const velocity = this.combat.skills.movement?.velocity;
      if (velocity) this.player.body.setVelocity(velocity.x,velocity.y);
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
    if (this.paused || this.combat.state !== "idle") return this.player.character;
    if (Object.values(shionTextures).every((key) => this.textures.exists(key))) {
      this.player.character = this.player.character === "rin" ? "shion" : "rin";
    }
    return this.player.character;
  }
}
