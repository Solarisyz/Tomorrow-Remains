import Phaser from "phaser";
import { reactionNames } from "../config/resonance";
import { skills, type Skill } from "../config/build";
import { TrainingRun, type Trial } from "../upgrades/TrainingRun";
import { TrainingMeter } from "../combat/TrainingMeter";
import { CombatView } from "../combat/CombatView";
import { DamageResolver } from "../combat/DamageResolver";
import { DodgePractice } from "../combat/DodgePractice";
import { CombatController } from "../combat/CombatController";
import { combatConfig } from "../config/combat";
import config from "../config/game.json";
import type { HealthState, InputSnapshot } from "../core/contracts";
import { preloadTrainingCharacters, shionTextures, type PlayerCharacter } from "../core/assets";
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
  trial?: Trial;
  training!: TrainingRun;
  meter!: TrainingMeter;
  tough = false;
  init({ trial }: { trial?: Trial } = {}) {
    this.trial = trial;
  }
  private practice!: DodgePractice;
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
    this.training = new TrainingRun(this.trial?.build);
    this.playerHealth = this.training.hp.state;
    this.meter = new TrainingMeter();
    this.tough = false;
    this.lastHit = undefined;

    this.combat = new CombatController(undefined,this.training,new DamageResolver(() => this.training.roll(), (hit, position) => {
      this.meter.record(hit);
      this.events.emit("combat:hit", hit);
      this.view.confirmHit(hit, position);
    }));
    this.combat.skills.enableRangeDebug();
    this.view = new CombatView(this,this.combat,true);
    this.practice = new DodgePractice(this);
    // Phaser 同帧内可能重复分发队列中的同一按键，重选升级只能消费一次。
    const handled = new WeakSet<KeyboardEvent>();
    const select = (e: KeyboardEvent) => {
      if (this.paused || e.repeat || handled.has(e)) return;
      handled.add(e);
      if (e.code === "KeyH") this.practice.start();
      if (e.key === "9") this.view.trainingPage = 1 - this.view.trainingPage;
      if (e.key === "0" && this.combat.state === "idle") this.combat.skills.resetTraining();
      if (/^[1-8]$/.test(e.key)) this.view.trainingSkill(this.view.trainingPage * 4 + (+e.key - 1) % 4, +e.key > 4 ? 1 : 0);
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
    this.physics.add.collider(this.player.collider, room.solids);
    // 突进若恰好停在木桩内，等玩家离开后再恢复阻挡，避免被物理分离推回。
    for (const target of this.targets) {
      let passing = false;
      this.physics.add.collider(this.player.collider, target.collider, undefined, () => {
        if (this.combat.skills.cast?.id === "dash") passing = true;
        return !passing;
      });
      const checkExit = () => {
        if (passing && !this.physics.overlap(this.player.collider, target.collider)) passing = false;
      };
      const world = this.physics.world;
      world.on("worldstep", checkExit);
      this.events.once("shutdown", () => world.off("worldstep", checkExit));
    }
    const solids = [...room.solids, ...this.targets.map(target => target.collider)];
    this.collisionBodies = [this.player.body, ...solids.map(({ body }) => body as Phaser.Physics.Arcade.StaticBody)];

    const offHit = this.gameEvents.on("target:damaged", ({ request, result }) => {
      this.lastHit = { damage: result.applied, name: skills[request.sourceId as Skill]?.name ?? reactionNames[request.sourceId as keyof typeof reactionNames] ?? this.combat.attack?.displayName ?? "—" };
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
    });
    this.scene.launch(sceneKeys.ui, { gameplay: this });
  }

  update(_time: number, delta: number): void {
    this.meter.update(delta / 1000);
    if (this.view.hitStop.frozen) return;
    this.inputSnapshot = this.inputManager.sample(this.player.position);
    const dt = Math.min(delta / 1000, combatConfig.maxDelta);
    for (const target of this.targets) target.update(dt);
    // 闪避期间按实际物理步进计时，避免高刷新率下多走或少走一步。
    const world = this.physics.world;
    const combatDt = this.combat.dodgeDirection || this.combat.skills.cast?.id === "dash" ? world.stepsLastFrame / world.fps : dt;
    this.combat.update(combatDt, this.inputSnapshot, this.player.position, this.targets);
    this.view.render(this.player, this.weapon, this.inputSnapshot, dt);
    this.practice.update(dt, this.player, this.view);
  }

  adjustSkill(index: number, action: "level" | "a" | "b") {
    const slot = this.combat.run.slots[index];
    if (this.paused || this.combat.state !== "idle" || !slot) return;
    this.combat.skills.resetTraining();
    if (action === "level") {
      slot.level = slot.level === 1 ? 2 : slot.level === 2 ? 3 : 1;
      delete slot.mutation;
    } else {
      // 训练时可直接比较两个满级分支，再点当前分支回到普通满级。
      slot.level = 3;
      if (slot.mutation === action) delete slot.mutation;
      else slot.mutation = action;
    }
  }

  applyTrainingChanges() {
    this.resetTargets(true);
  }

  resetTargets(editing = false): void {
    if (this.paused && !editing) return;
    this.inputSnapshot = this.inputManager.sample(this.player.position);
    this.combat.resetTraining(this.inputSnapshot.aim);
    this.setPlayerHealth(this.training.hp.state);
    this.meter.reset();
    this.practice.reset();
    this.targets.forEach((target) => target.reset(this.tough ? 100000 : config.dummy.maxHealth));
    this.lastHit = undefined;
    this.view.silence();
    this.view.hitStop.reset();
    this.view.feedback.reset();
    this.view.render(this.player, this.weapon, this.inputSnapshot);
    if (this.paused) this.player.body.stop();
  }

  setPlayerHealth(health: HealthState): void {
    this.playerHealth = health;
    this.gameEvents.emit("player:health", health);
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.inputManager.reset();
    this.player.body.setVelocity(0);
    if (this.paused) {
      this.view.silence();
      this.scene.pause();
    } else {
      this.player.resumeDodge();
      const velocity = this.combat.skills.movement?.velocity;
      if (velocity) this.player.body.setVelocity(velocity.x,velocity.y);
      this.scene.resume();
    }
    this.gameEvents.emit("pause:changed", this.paused);
  }

  restartTraining(): void {
    this.startingCharacter = this.player.character;
    this.scene.stop(sceneKeys.ui);
    this.scene.restart({ trial: this.trial });
  }

  leaveTraining(): void {
    this.startingCharacter = "rin";
    this.trial = undefined;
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
