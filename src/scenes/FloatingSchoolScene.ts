import Phaser from "phaser";
import { ExpeditionCombat } from "../combat/ExpeditionCombat";
import { ExpeditionRun, schoolRewards } from "../upgrades/ExpeditionRun";
import { BuildPanel } from "../ui/BuildPanel";
import { combatConfig } from "../config/combat";
import {
  floatingSchool, schoolInteractionKey, schoolInteractionRadius, type SchoolStage,
} from "../config/floatingSchool";
import gameConfig from "../config/game.json";
import type { Point } from "../core/contracts";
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

export type FloatingSchoolArrival = {
  stage?: SchoolStage;
  run?: ExpeditionRun;
  music?: SchoolMusic;
  stableReturn?: Point;
};
type Phase = "exploring" | "resting" | "reward" | "paused" | "failed" | "leaving";

export class FloatingSchoolScene extends Phaser.Scene {
  private stage: SchoolStage = "entrance";
  private phase: Phase = "exploring";
  private run!: ExpeditionRun;
  private music?: SchoolMusic;
  private encounter?: SchoolEncounter;
  private timeMs = 0;
  private stabilized = false;
  private stableReturn?: Point;
  private player!: PlaceholderPlayer;
  private controls!: InputManager;
  private battle!: ExpeditionCombat;
  private panel!: BuildPanel;
  private weapon!: WeaponMount;
  private hud!: ExpeditionHud;
  private marker!: Phaser.GameObjects.Container;
  private markerLabel!: Phaser.GameObjects.Text;

  constructor() {
    super(sceneKeys.floatingSchool);
  }

  init({ stage = "entrance", run, music, stableReturn }: FloatingSchoolArrival = {}): void {
    this.stage = stage;
    this.stableReturn = stage === "stable" ? stableReturn : undefined;
    this.music = music;
    this.run = run ?? new ExpeditionRun(stage === "stable" ? "stable" : "school");
    this.run.resetEncounter();
    this.phase = "exploring";
    this.stabilized = false;
    this.encounter = undefined;
    this.timeMs = 0;
  }

  preload(): void {
    const { texture, url } = this.map;
    if (!this.textures.exists(texture)) this.load.image(texture, url);
    SchoolMusic.preload(this);
  }

  create(): void {
    const { name, section, spawn, waves } = this.map;
    const { walls, terrain } = createFloatingSchoolMap(this, this.stage);
    this.physics.world.resume();
    this.player = new PlaceholderPlayer(this);
    const position = this.stableReturn ?? spawn;
    this.player.body.reset(position.x, position.y);
    this.physics.add.collider(this.player.collider, walls);
    this.controls = new InputManager(this);
    this.weapon = new WeaponMount(this, gameConfig.player.weaponOffset);
    this.hud = new ExpeditionHud(this, name, section);
    this.battle = new ExpeditionCombat(this, this.run, this.player, this.weapon, this.controls, this.hud, {
      targets: origin => this.encounter?.targets(origin) ?? [],
      blocked: point => terrain.blocked(point),
    });
    const shop = this.stage === "stable"
      ? { name: "整备商店", restHint: "关闭后返回稳定区" }
      : this.stage === "entrance"
        ? { name: "整备商店", restHint: "关闭后开始通讯" }
        : { name };
    this.panel = new BuildPanel(this, this.run, () => {
      if (this.phase === "resting") this.finishRest();
      else this.continueInvestigation();
    }, shop);

    const ring = this.add.ellipse(0, 0, 42, 22, 0x183550, 0.8).setStrokeStyle(2, 0x99f0ff);
    const center = this.add.polygon(0, 0, [0, 6, 6, 0, 12, 6, 6, 12], 0xc7faff).setOrigin(0.5);
    this.marker = this.add.container(0, 0, [ring, center]).setDepth(-1);
    this.markerLabel = label(this, 0, 0, "", 15, "#edfaff", true)
      .setOrigin(0.5, 1).setBackgroundColor("#183550").setPadding(9, 4, 9, 4).setDepth(6);
    if (waves) {
      this.marker.setVisible(false);
      this.markerLabel.setVisible(false);
      this.encounter = new SchoolEncounter(this, waves, walls, terrain, status => this.hud.setStatus(status),
        () => this.player.position);
    } else {
      this.placeMarker();
    }
    if (this.run.phase === "opening") {
      this.physics.world.pause();
      this.panel.select();
    }

    this.input.keyboard?.on(`keydown-${schoolInteractionKey}`, this.interact, this)
      .on("keydown-ESC", this.togglePause, this)
      .on(`keydown-${restartKey}`, this.restart).on("keydown-M", this.menu);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.cameras.main.fadeIn(280, 28, 26, 57);
    const startingMusic = !this.music;
    this.music ??= new SchoolMusic(this);
    if (this.stage === "entrance" || this.stage === "stable") this.music.rest(this);
    else if (this.stage === "corridor" || startingMusic) this.music.battle(this);
    const rest = this.map.rest;
    if (rest) {
      const { x, y } = rest;
      this.add.ellipse(x, y, 48, 24, 0x12473c, 0.9).setStrokeStyle(2, 0x86ffcb).setDepth(-1);
      this.add.graphics().setDepth(-1).fillStyle(0x9dffda)
        .fillRect(x - 8, y - 2, 16, 4).fillRect(x - 2, y - 8, 4, 16);
      label(this, x, y - 18, rest.name!, 15, "#acffda", true)
        .setOrigin(0.5, 1).setBackgroundColor("#103a36").setPadding(9, 4, 9, 4).setDepth(6);
    }
  }

  update(_time: number, delta: number): void {
    if (this.phase !== "exploring" || this.run.phase === "opening" || this.battle.frozen) return;
    this.timeMs += Math.min(delta, 50);
    this.battle.update(Math.min(delta / 1000, combatConfig.maxDelta), this.timeMs);
    if (this.encounter) {
      const cleared = this.encounter.update(this.timeMs, this.battle.hurtPlayer);
      if (this.run.hp.state.current === 0) this.fail();
      else if (cleared) this.showReward();
      return;
    }
    if (this.nearRest) {
      this.hud.setPrompt(`[${schoolInteractionKey}] ${this.map.rest!.action}`);
      return;
    }
    const waypoint = this.waypoint;
    if (waypoint) {
      this.hud.setPrompt(waypoint.action && this.nearWaypoint ? `[${schoolInteractionKey}]  ${waypoint.action}` : "");
    } else {
      this.hud.setPrompt("M 返回主菜单");
    }
  }

  private get map() { return floatingSchool[this.stage]; }
  private get waypoint() {
    if (this.stableReturn) return this.map.exit;
    return (this.stabilized && this.map.exit) || this.map.goal;
  }
  private get nearRest() {
    const rest = this.map.rest;
    return rest && Phaser.Math.Distance.BetweenPoints(this.player.position, rest) <= schoolInteractionRadius;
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
    this.markerLabel.setPosition(x, y - 15).setText(name ?? "").setVisible(Boolean(name));
    this.hud.setStatus(this.stabilized ? "返航坐标已同步" : name ? `前往${name}` : "安全区");
  }

  private interact(event: KeyboardEvent): void {
    if (event.repeat || this.run.phase === "opening" || this.phase !== "exploring" || this.encounter) return;
    if (this.nearRest) return this.openRest();
    if (!this.nearWaypoint) return;

    if (this.stage === "stable") {
      const position = { ...this.player.position };
      if (this.stableReturn) {
        this.music?.finish(this);
        this.leave(music => {
          music?.destroy();
          this.scene.start(sceneKeys.rooftopIntro, { run: this.run, stableReturn: position });
        }, 520);
      } else {
        this.startSchoolDialogue("stableNode", position);
      }
      return;
    }

    if (this.stage === "entrance") {
      this.openRest();
      return;
    }

    const { next, exit } = this.map;
    if (exit && !this.stabilized) {
      this.stabilized = true;
      this.hud.setPrompt("");
      this.hud.setCaption(schoolDialogue.stabilized);
      this.placeMarker();
    } else if (next) {
      this.hud.setCaption();
      this.leave(music => this.scene.restart({ stage: next, run: this.run, music }));
    }
  }

  private openRest(): void {
    if (!this.run.openRestShop()) return;
    this.phase = "resting";
    this.freezeForModal();
    this.panel.shop();
  }

  private readonly finishRest = (): void => {
    if (this.phase !== "resting") return;
    if (this.stage === "stable") {
      this.hud.setHealth(this.run.hp.state);
      this.placeMarker();
      this.resumeExploring();
    } else {
      this.startSchoolDialogue("schoolArrival");
    }
  };

  private startSchoolDialogue(section: "schoolArrival" | "stableNode", stableReturn?: Point): void {
    this.music?.dialogue(this);
    this.leave(music => this.scene.start(sceneKeys.story, {
      section, run: this.run, music, stableReturn,
    }), SchoolMusic.dialogueFadeMs);
  }

  private showReward(): void {
    this.encounter = undefined;
    this.phase = "reward";
    this.freezeForModal();
    const reward = schoolRewards[this.stage];
    if (reward === null) {
      this.continueInvestigation();
      return;
    }
    if (!this.run.clear(reward)) throw Error("教学楼强化阶段与出勤进度不符");
    this.panel.reward();
  }

  private continueInvestigation(): void {
    this.hud.setHealth(this.run.hp.state);
    if (this.phase === "reward") this.placeMarker();
    this.resumeExploring();
  }

  private fail(): void {
    this.run.end();
    this.phase = "failed";
    this.encounter?.stop();
    this.freezeForModal();
    this.music?.finish(this);
    this.hud.setStatus("出勤中止");
    this.hud.showResult("返航锚已启动", "凛已撤离教学楼。重新出勤将重置本局构筑。", this.restart, this.menu);
  }

  private freezeForModal(): void {
    this.battle.stop();
    this.stopInput();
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
    if (event?.repeat || this.run.phase === "opening") return;
    if (this.phase === "resting") {
      if (this.run.closeShop(this.run.offerId)) {
        this.panel.hide();
        this.finishRest();
      }
      return;
    }
    if (this.phase === "exploring") {
      this.phase = "paused";
      this.controls.reset();
      this.physics.world.pause();
      this.battle.view.silence();
      this.tweens.pauseAll();
      this.music?.pause();
      this.hud.showPause(() => this.togglePause(), this.restart, this.menu,
        () => this.panel.stats(() => this.panel.hide()));
    } else {
      this.resumeExploring();
    }
  }

  private resumeExploring(): void {
    this.phase = "exploring";
    this.panel.hide();
    this.hud.closeModal();
    this.controls.reset();
    this.physics.world.resume();
    this.tweens.resumeAll();
    this.music?.resume();
  }

  private readonly restart = (event?: KeyboardEvent): void => {
    if (event?.repeat || this.phase === "leaving") return;
    this.phase = "leaving";
    this.run.end();
    if (this.run.start === "garden") this.scene.start(sceneKeys.skyGarden, { stage: 0 });
    else this.scene.restart({ stage: this.run.start === "stable" ? "stable" : "entrance" });
  };

  private readonly menu = (event?: KeyboardEvent): void => {
    if (event?.repeat || this.phase === "leaving") return;
    this.phase = "leaving";
    this.run.end();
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
