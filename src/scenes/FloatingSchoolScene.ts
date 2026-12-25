import Phaser from "phaser";
import { CombatController } from "../combat/CombatController";
import { CombatFeedback } from "../combat/CombatFeedback";
import { combatConfig } from "../config/combat";
import {
  floatingSchool, schoolInteractionKey, schoolInteractionRadius, type SchoolStage,
} from "../config/floatingSchool";
import gameConfig from "../config/game.json";
import { gardenCombat } from "../config/skyGarden";
import { InputManager } from "../core/InputManager";
import { restartKey } from "../core/keyBindings";
import { createFloatingSchoolMap } from "../levels/FloatingSchoolMap";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { schoolDialogue } from "../story/chapterOne";
import { ExpeditionHud } from "../ui/ExpeditionHud";
import { label } from "../ui/academyWidgets";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

type Arrival = { stage?: SchoolStage; health?: number };
type Phase = "exploring" | "resting" | "paused" | "complete" | "leaving";

export class FloatingSchoolScene extends Phaser.Scene {
  private stage: SchoolStage = "entrance";
  private phase: Phase = "exploring";
  private health = gardenCombat.health;
  private stabilized = false;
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

  init({ stage = "entrance", health = gardenCombat.health }: Arrival = {}): void {
    this.stage = stage;
    this.health = health;
    this.phase = "exploring";
    this.stabilized = false;
  }

  preload(): void {
    const { texture, url } = this.map;
    if (!this.textures.exists(texture)) this.load.image(texture, url);
  }

  create(): void {
    const { name, section, spawn } = this.map;
    const walls = createFloatingSchoolMap(this, this.stage);
    this.player = new PlaceholderPlayer(this);
    this.player.body.reset(spawn.x, spawn.y);
    this.physics.add.collider(this.player.collider, walls);
    this.controls = new InputManager(this);
    this.combat = new CombatController();
    this.feedback = new CombatFeedback(this);
    this.weapon = new WeaponMount(this, gameConfig.player.weaponOffset);
    this.hud = new ExpeditionHud(this, name, section);
    this.hud.setHealth({ current: this.health, max: gardenCombat.health });

    const ring = this.add.ellipse(0, 0, 42, 22, 0x183550, 0.8).setStrokeStyle(2, 0x99f0ff);
    const center = this.add.polygon(0, 0, [0, 6, 6, 0, 12, 6, 6, 12], 0xc7faff).setOrigin(0.5);
    this.marker = this.add.container(0, 0, [ring, center]).setDepth(-1);
    this.markerLabel = label(this, 0, 0, "", 15, "#edfaff", true)
      .setOrigin(0.5, 1).setBackgroundColor("#183550").setPadding(9, 4, 9, 4).setDepth(6);
    this.placeMarker();
    this.updatePlayer(0);

    this.input.keyboard?.on(`keydown-${schoolInteractionKey}`, this.interact, this)
      .on("keydown-ESC", this.togglePause, this)
      .on(`keydown-${restartKey}`, this.restart).on("keydown-M", this.menu);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.cameras.main.fadeIn(280, 28, 26, 57);
  }

  update(_time: number, delta: number): void {
    if (this.phase !== "exploring") return;
    this.updatePlayer(Math.min(delta / 1000, combatConfig.maxDelta));
    this.hud.setPrompt(this.nearWaypoint ? `[${schoolInteractionKey}]  ${this.waypoint.action}` : "");
  }

  private get map() { return floatingSchool[this.stage]; }
  private get waypoint() { return (this.stabilized && this.map.exit) || this.map.goal; }
  private get nearWaypoint() {
    return Phaser.Math.Distance.BetweenPoints(this.player.position, this.waypoint) <= schoolInteractionRadius;
  }

  private placeMarker(): void {
    const { x, y, name } = this.waypoint;
    this.marker.setPosition(x, y);
    this.markerLabel.setPosition(x, y - 15).setText(name);
    this.hud.setStatus(this.stabilized ? "返航坐标已同步" : `前往${name}`);
  }

  private updatePlayer(dt: number): void {
    const input = this.controls.sample();
    const world = this.physics.world;
    const combatDt = this.combat.dodgeDirection ? world.stepsLastFrame / world.fps : dt;
    this.combat.update(combatDt, input, this.player.position, []);
    const { facing, dodgeDirection, attack } = this.combat;
    this.player.move(input, dodgeDirection ?? facing, dodgeDirection, !!attack);
    this.feedback.update(dt, this.combat, this.player, this.weapon);
    this.hud.setDodge(dodgeDirection ? this.combat.elapsed / combatConfig.dodgeDuration
      : Number(!attack || this.combat.canCancel));
  }

  private interact(event: KeyboardEvent): void {
    if (event.repeat || this.phase !== "exploring" || !this.nearWaypoint) return;

    if (this.stage === "entrance") {
      this.phase = "resting";
      this.freezeForModal();
      this.hud.showRest(() => {
        if (this.phase !== "resting") return;
        this.leave(() => this.scene.start(sceneKeys.story, { section: "schoolArrival", health: this.health }));
      });
      return;
    }

    const { next, exit } = this.map;
    if (next) {
      this.leave(() => this.scene.restart({ stage: next, health: this.health }));
    } else if (exit && !this.stabilized) {
      this.stabilized = true;
      this.hud.setPrompt("");
      this.hud.setCaption(schoolDialogue.stabilized);
      this.placeMarker();
    } else {
      this.phase = "complete";
      this.freezeForModal();
      this.hud.setCaption();
      this.hud.showResult("教学楼调查完成", "返航坐标已同步。裂口通往天台，下一段调查待开放。",
        this.restart, this.menu);
    }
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

  private leave(start: () => void): void {
    this.phase = "leaving";
    this.hud.closeModal();
    this.stopInput();
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, start);
    this.cameras.main.fadeOut(250, 28, 26, 57);
  }

  private togglePause(event?: KeyboardEvent): void {
    if (event?.repeat || this.phase === "leaving" || this.phase === "complete") return;
    if (this.phase === "exploring") {
      this.phase = "paused";
      this.stopInput();
      this.hud.showPause(() => this.togglePause(), this.restart, this.menu);
    } else {
      this.phase = "exploring";
      this.hud.closeModal();
      this.controls.reset();
      this.physics.world.resume();
    }
  }

  private readonly restart = (event?: KeyboardEvent): void => {
    if (event?.repeat || this.phase === "leaving") return;
    this.phase = "leaving";
    this.scene.restart({ stage: "entrance", health: this.health });
  };

  private readonly menu = (event?: KeyboardEvent): void => {
    if (event?.repeat || this.phase === "leaving") return;
    this.phase = "leaving";
    this.scene.start(sceneKeys.menu);
  };

  private shutdown(): void {
    this.controls.destroy();
    this.input.keyboard?.off(`keydown-${schoolInteractionKey}`, this.interact, this)
      .off("keydown-ESC", this.togglePause, this)
      .off(`keydown-${restartKey}`, this.restart).off("keydown-M", this.menu);
  }
}
