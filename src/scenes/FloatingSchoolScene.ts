import Phaser from "phaser";
import { CombatController } from "../combat/CombatController";
import { CombatFeedback } from "../combat/CombatFeedback";
import { combatConfig } from "../config/combat";
import {
  floatingSchool, schoolInteractionKey, schoolInteractionRadius, type SchoolStage,
} from "../config/floatingSchool";
import gameConfig from "../config/game.json";
import { gardenCombat } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import { Health } from "../core/Health";
import { InputManager } from "../core/InputManager";
import { restartKey } from "../core/keyBindings";
import { SchoolMusic } from "../core/SchoolMusic";
import { SchoolEncounter } from "../enemies/SchoolEncounter";
import { createFloatingSchoolMap } from "../levels/FloatingSchoolMap";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { schoolDialogue } from "../story/chapterOne";
import { ExpeditionHud } from "../ui/ExpeditionHud";
import { label } from "../ui/academyWidgets";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

type Arrival = { stage?: SchoolStage; health?: number; music?: SchoolMusic; stableReturn?: Point };
type Phase = "exploring" | "resting" | "reward" | "paused" | "failed" | "complete" | "leaving";

export class FloatingSchoolScene extends Phaser.Scene {
  private stage: SchoolStage = "entrance";
  private phase: Phase = "exploring";
  private health!: Health;
  private music?: SchoolMusic;
  private encounter?: SchoolEncounter;
  private timeMs = 0;
  private protectedUntil = 0;
  private stabilized = false;
  private stableReturn?: Point;
  private player!: PlaceholderPlayer;
  private controls!: InputManager;
  private combat!: CombatController;
  private feedback!: CombatFeedback;
  private weapon!: WeaponMount;
  private hud!: ExpeditionHud;
  private marker!: Phaser.GameObjects.Container;
  private markerLabel!: Phaser.GameObjects.Text;

  constructor() {
    super(sceneKeys.floatingSchool);
  }

  init({ stage = "entrance", health = gardenCombat.health, music, stableReturn }: Arrival = {}): void {
    this.stage = stage;
    this.stableReturn = stage === "stable" ? stableReturn : undefined;
    this.music = music;
    this.health = new Health(gardenCombat.health);
    this.health.takeDamage({ amount: gardenCombat.health - health });
    this.phase = "exploring";
    this.stabilized = false;
    this.encounter = undefined;
    this.timeMs = 0;
    this.protectedUntil = 0;
  }

  preload(): void {
    const { texture, url } = this.map;
    if (!this.textures.exists(texture)) this.load.image(texture, url);
    SchoolMusic.preload(this);
  }

  create(): void {
    const { name, section, spawn, waves } = this.map;
    const { walls, terrain } = createFloatingSchoolMap(this, this.stage);
    this.player = new PlaceholderPlayer(this);
    const position = this.stableReturn ?? spawn;
    this.player.body.reset(position.x, position.y);
    this.physics.add.collider(this.player.collider, walls);
    this.controls = new InputManager(this);
    this.combat = new CombatController();
    this.feedback = new CombatFeedback(this);
    this.weapon = new WeaponMount(this, gameConfig.player.weaponOffset);
    this.hud = new ExpeditionHud(this, name, section);
    this.hud.setHealth(this.health.state);

    const ring = this.add.ellipse(0, 0, 42, 22, 0x183550, 0.8).setStrokeStyle(2, 0x99f0ff);
    const center = this.add.polygon(0, 0, [0, 6, 6, 0, 12, 6, 6, 12], 0xc7faff).setOrigin(0.5);
    this.marker = this.add.container(0, 0, [ring, center]).setDepth(-1);
    this.markerLabel = label(this, 0, 0, "", 15, "#edfaff", true)
      .setOrigin(0.5, 1).setBackgroundColor("#183550").setPadding(9, 4, 9, 4).setDepth(6);
    if (waves) {
      this.marker.setVisible(false);
      this.markerLabel.setVisible(false);
      this.encounter = new SchoolEncounter(this, waves, walls, terrain, status => this.hud.setStatus(status),
        this.hitEnemy, () => this.player.position);
    } else {
      this.placeMarker();
    }
    this.updatePlayer(0);

    this.input.keyboard?.on(`keydown-${schoolInteractionKey}`, this.interact, this)
      .on("keydown-ESC", this.togglePause, this)
      .on(`keydown-${restartKey}`, this.restart).on("keydown-M", this.menu);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.cameras.main.fadeIn(280, 28, 26, 57);
    const startingMusic = !this.music;
    this.music ??= new SchoolMusic(this);
    if (this.stage === "entrance" || this.stage === "stable") this.music.rest(this);
    else if (this.stage === "corridor" || startingMusic) this.music.battle(this);
  }

  update(_time: number, delta: number): void {
    if (this.phase !== "exploring") return;
    this.timeMs += Math.min(delta, 50);
    this.updatePlayer(Math.min(delta / 1000, combatConfig.maxDelta));
    if (this.encounter) {
      const cleared = this.encounter.update(this.timeMs, this.hurtPlayer);
      if (this.health.state.current === 0) this.fail();
      else if (cleared) this.showReward();
      return;
    }
    const waypoint = this.waypoint;
    if (waypoint) this.hud.setPrompt(this.nearWaypoint ? `[${schoolInteractionKey}]  ${waypoint.action}` : "");
    else this.hud.setPrompt("M 返回主菜单");
  }

  private get map() { return floatingSchool[this.stage]; }
  private get waypoint() {
    if (this.stableReturn) return;
    return (this.stabilized && this.map.exit) || this.map.goal;
  }
  private get nearWaypoint() {
    const waypoint = this.waypoint;
    return !!waypoint && Phaser.Math.Distance.BetweenPoints(this.player.position, waypoint) <= schoolInteractionRadius;
  }

  private placeMarker(): void {
    const waypoint = this.waypoint;
    if (!waypoint) {
      this.marker.setVisible(false);
      this.markerLabel.setVisible(false);
      this.hud.setStatus(this.stableReturn ? "通讯已恢复" : "安全区");
      return;
    }
    const { x, y, name } = waypoint;
    this.marker.setPosition(x, y).setVisible(true);
    this.markerLabel.setPosition(x, y - 15).setText(name).setVisible(true);
    this.hud.setStatus(this.stabilized ? "返航坐标已同步" : `前往${name}`);
  }

  private updatePlayer(dt: number): void {
    const input = this.controls.sample();
    const world = this.physics.world;
    const combatDt = this.combat.dodgeDirection ? world.stepsLastFrame / world.fps : dt;
    const origin = this.player.position;
    const targets = this.combat.attack ? this.encounter?.targets(origin) ?? [] : [];
    this.combat.update(combatDt, input, origin, targets);
    const { facing, dodgeDirection, attack } = this.combat;
    this.player.move(input, dodgeDirection ?? facing, dodgeDirection, !!attack);
    this.feedback.update(dt, this.combat, this.player, this.weapon);
    if (!this.combat.isInvulnerable && this.timeMs < this.protectedUntil) {
      this.player.sprite.setAlpha(Math.floor(this.timeMs / 65) % 2 ? 0.64 : 1);
    }
    this.hud.setDodge(dodgeDirection ? this.combat.elapsed / combatConfig.dodgeDuration
      : Number(!attack || this.combat.canCancel));
  }

  private interact(event: KeyboardEvent): void {
    if (event.repeat || this.phase !== "exploring" || this.encounter || !this.nearWaypoint) return;

    if (this.stage === "stable") {
      this.startSchoolDialogue("stableNode", { ...this.player.position });
      return;
    }

    if (this.stage === "entrance") {
      this.phase = "resting";
      this.freezeForModal();
      this.hud.showRest(() => {
        if (this.phase !== "resting") return;
        this.startSchoolDialogue("schoolArrival");
      });
      return;
    }

    const { next, exit } = this.map;
    if (next) {
      this.leave(music => this.scene.restart({ stage: next, health: this.health.state.current, music }));
    } else if (exit && !this.stabilized) {
      this.stabilized = true;
      this.hud.setPrompt("");
      this.hud.setCaption(schoolDialogue.stabilized);
      this.placeMarker();
    } else {
      this.phase = "complete";
      this.freezeForModal();
      this.music?.finish(this);
      this.hud.setCaption();
      this.hud.showResult("教学楼调查完成", "返航坐标已同步。裂口通往天台，下一段调查待开放。",
        this.restart, this.menu);
    }
  }

  private startSchoolDialogue(section: "schoolArrival" | "stableNode", stableReturn?: Point): void {
    this.music?.dialogue(this);
    this.leave(music => this.scene.start(sceneKeys.story, {
      section, health: this.health.state.current, music, stableReturn,
    }), SchoolMusic.dialogueFadeMs);
  }

  private readonly hitEnemy = (position: Point, amount: number): void => {
    this.feedback.hit(position, amount, this.combat.comboIndex === 3);
  };

  private readonly hurtPlayer = (damage: number): void => {
    if (this.combat.isInvulnerable || this.timeMs < this.protectedUntil) return;
    this.protectedUntil = this.timeMs + gardenCombat.hitProtectionMs;
    this.hud.setHealth(this.health.takeDamage({ amount: damage }).health);
  };

  private showReward(): void {
    this.encounter = undefined;
    this.phase = "reward";
    this.freezeForModal();
    this.hud.showReward(() => {
      if (this.phase !== "reward") return;
      this.placeMarker();
      this.resumeExploring();
    });
  }

  private fail(): void {
    this.phase = "failed";
    this.encounter?.stop();
    this.freezeForModal();
    this.music?.finish(this);
    this.hud.setStatus("出勤中止");
    this.hud.showResult("返航锚已启动", "凛已撤离教学楼。可从教学楼入口重新调查。", this.restart, this.menu);
  }

  private freezeForModal(): void {
    const { facing } = this.combat;
    this.combat = new CombatController();
    this.combat.facing = facing;
    this.stopInput();
    this.player.move(this.controls.sample(), facing);
    this.feedback.update(0, this.combat, this.player, this.weapon);
    this.hud.setDodge(1);
  }

  private stopInput(): void {
    this.player.body.stop();
    this.controls.reset();
    this.physics.world.pause();
    this.hud.setPrompt("");
  }

  private leave(start: (music?: SchoolMusic) => void, duration = 250): void {
    this.phase = "leaving";
    this.hud.closeModal();
    this.stopInput();
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const music = this.music;
      this.music = undefined;
      start(music);
    });
    this.cameras.main.fadeOut(duration, 28, 26, 57);
  }

  private togglePause(event?: KeyboardEvent): void {
    if (event?.repeat || this.phase === "leaving" || this.phase === "complete"
      || this.phase === "failed" || this.phase === "reward") return;
    if (this.phase === "exploring") {
      this.phase = "paused";
      this.stopInput();
      this.tweens.pauseAll();
      this.music?.pause();
      this.hud.showPause(() => this.togglePause(), this.restart, this.menu);
    } else {
      this.resumeExploring();
    }
  }

  private resumeExploring(): void {
    this.phase = "exploring";
    this.hud.closeModal();
    this.controls.reset();
    this.physics.world.resume();
    this.tweens.resumeAll();
    this.music?.resume();
  }

  private readonly restart = (event?: KeyboardEvent): void => {
    if (event?.repeat || this.phase === "leaving") return;
    this.phase = "leaving";
    this.scene.restart({ stage: this.stage === "stable" ? "stable" : "entrance" });
  };

  private readonly menu = (event?: KeyboardEvent): void => {
    if (event?.repeat || this.phase === "leaving") return;
    this.phase = "leaving";
    this.scene.start(sceneKeys.menu);
  };

  private shutdown(): void {
    this.music?.destroy();
    this.music = undefined;
    this.controls.destroy();
    this.input.keyboard?.off(`keydown-${schoolInteractionKey}`, this.interact, this)
      .off("keydown-ESC", this.togglePause, this)
      .off(`keydown-${restartKey}`, this.restart).off("keydown-M", this.menu);
  }
}
