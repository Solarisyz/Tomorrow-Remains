import Phaser from "phaser";
import { CombatController } from "../combat/CombatController";
import { CombatView } from "../combat/CombatView";
import { DamageResolver } from "../combat/DamageResolver";
import { combatConfig } from "../config/combat";
import {
  floatingSchool, schoolInteractionKey, schoolInteractionRadius, type SchoolStage,
} from "../config/floatingSchool";
import gameConfig from "../config/game.json";
import { gardenCombat } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import { InputManager } from "../core/InputManager";
import { restartKey } from "../core/keyBindings";
import { SchoolMusic } from "../core/SchoolMusic";
import { SchoolEncounter } from "../enemies/SchoolEncounter";
import type { GardenHit } from "../enemies/GardenSporeVolleys";
import { createFloatingSchoolMap } from "../levels/FloatingSchoolMap";
import type { SchoolTerrain } from "../levels/SchoolTerrain";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { schoolDialogue } from "../story/chapterOne";
import { BuildPanel } from "../ui/BuildPanel";
import { ExpeditionHud } from "../ui/ExpeditionHud";
import { label } from "../ui/academyWidgets";
import { RunState } from "../upgrades/RunState";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

export type FloatingSchoolArrival = {
  stage?: SchoolStage;
  run?: RunState;
  music?: SchoolMusic;
  stableReturn?: Point;
  stableShopClosed?: boolean;
};
type Phase = "exploring" | "resting" | "reward" | "paused" | "failed" | "leaving";

export class FloatingSchoolScene extends Phaser.Scene {
  private stage: SchoolStage = "entrance";
  private phase: Phase = "exploring";
  private run!: RunState;
  private music?: SchoolMusic;
  private encounter?: SchoolEncounter;
  private timeMs = 0;
  private protectedUntil = 0;
  private stabilized = false;
  private stableReturn?: Point;
  private stableShopClosed = false;
  private player!: PlaceholderPlayer;
  private controls!: InputManager;
  private combat!: CombatController;
  private view!: CombatView;
  private panel!: BuildPanel;
  private terrain!: SchoolTerrain;
  private weapon!: WeaponMount;
  private hud!: ExpeditionHud;
  private marker!: Phaser.GameObjects.Container;
  private markerLabel!: Phaser.GameObjects.Text;

  constructor() {
    super(sceneKeys.floatingSchool);
  }

  init({ stage = "entrance", run, music, stableReturn, stableShopClosed = false }: FloatingSchoolArrival = {}): void {
    this.stage = stage;
    this.stableReturn = stage === "stable" ? stableReturn : undefined;
    this.stableShopClosed = Boolean(this.stableReturn && stableShopClosed);
    this.music = music;
    this.run = run ?? RunState.atSchoolEntry(stage === "stable" ? "stable" : "entrance");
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
    this.terrain = terrain;
    this.physics.world.resume();
    this.player = new PlaceholderPlayer(this);
    const position = this.stableReturn ?? spawn;
    this.player.body.reset(position.x, position.y);
    this.physics.add.collider(this.player.collider, walls);
    this.controls = new InputManager(this);
    this.combat = this.makeCombat();
    this.view = new CombatView(this, this.combat, false, 104);
    this.panel = new BuildPanel(this, this.run, this.finishRest, this.stage === "stable"
      ? { kind: "rest", title: "补给商店", afterClose: "关闭后可前往天台入口" }
      : { kind: "rest", title: "休息站", afterClose: "关闭后开始通讯" });
    this.weapon = new WeaponMount(this, gameConfig.player.weaponOffset);
    this.hud = new ExpeditionHud(this, name, section);
    this.hud.setHealth(this.run.hp.state);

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
    if (this.stableReturn && !this.stableShopClosed) this.openRest();
  }

  update(_time: number, delta: number): void {
    if (this.phase !== "exploring" || this.view.hitStop.frozen) return;
    this.timeMs += Math.min(delta, 50);
    this.updatePlayer(Math.min(delta / 1000, combatConfig.maxDelta));
    if (this.encounter) {
      const cleared = this.encounter.update(this.timeMs, this.hurtPlayer);
      if (this.run.hp.state.current === 0) this.fail();
      else if (cleared) this.showReward();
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
    if (this.stableReturn) return this.stableShopClosed ? this.map.exit : undefined;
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
    this.markerLabel.setPosition(x, y - 15).setText(name ?? "").setVisible(Boolean(name));
    this.hud.setStatus(this.stabilized ? "返航坐标已同步" : name ? `前往${name}` : "安全区");
  }

  private makeCombat(): CombatController {
    const damage = new DamageResolver(Math.random, hit => {
      this.events.emit("combat:hit", hit);
      this.view.hitStop.request(hit);
    });
    const combat = new CombatController(undefined, this.run, damage);
    combat.skills.blocked = point => !this.terrain.canStand(point, 0);
    return combat;
  }

  private updatePlayer(dt: number): void {
    const input = this.controls.sample();
    const world = this.physics.world;
    const { skills, dodgeDirection } = this.combat;
    const combatDt = dodgeDirection || skills.cast?.id === "dash" ? world.stepsLastFrame / world.fps : dt;
    const origin = this.player.position;
    const attacking = this.combat.attack || skills.cast || skills.bolts.length;
    const targets = attacking ? this.encounter?.targets(origin) ?? [] : [];
    this.combat.update(combatDt, input, origin, targets);
    this.view.render(this.player, this.weapon, input, dt);
    if (!this.view.feedback.playerImpact.active && !this.combat.isInvulnerable && this.timeMs < this.protectedUntil) {
      this.player.sprite.setAlpha(Math.floor(this.timeMs / 65) % 2 ? 0.64 : 1);
    }
    this.hud.setDodge(this.combat.dodgeDirection ? this.combat.elapsed / combatConfig.dodgeDuration
      : Number(this.combat.state === "idle" || this.combat.canCancel || skills.recovery));
  }

  private interact(event: KeyboardEvent): void {
    if (event.repeat || this.phase !== "exploring" || this.encounter || !this.nearWaypoint) return;

    if (this.stage === "stable") {
      const position = { ...this.player.position };
      if (this.stableShopClosed) {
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
      this.stableShopClosed = true;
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

  private readonly hitEnemy = (position: Point, amount: number): void => {
    this.view.feedback.hit(position, amount, this.combat.comboIndex === 3);
  };

  private readonly hurtPlayer: GardenHit = (damage, sourceId, source) => {
    if (this.combat.isInvulnerable || this.timeMs < this.protectedUntil) return;
    const hit = this.run.receiveDamage(this.combat.damage, damage, sourceId);
    if (!hit || !(hit.applied || hit.absorbed)) return;
    this.protectedUntil = this.timeMs + gardenCombat.hitProtectionMs;
    this.view.receiveHit(source, this.player, this.weapon, hit.applied === 0);
    this.hud.setHealth(hit.health);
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
    this.run.phase = "ended";
    this.phase = "failed";
    this.encounter?.stop();
    this.freezeForModal();
    this.music?.finish(this);
    this.hud.setStatus("出勤中止");
    this.hud.showResult("返航锚已启动", "凛已撤离教学楼。可从教学楼入口重新调查。", this.restart, this.menu);
  }

  private freezeForModal(): void {
    const { facing } = this.combat;
    this.stopInput();
    this.combat = this.makeCombat();
    this.view.combat = this.combat;
    this.combat.facing = facing;
    this.view.hitStop.reset();
    this.view.feedback.reset();
    this.view.render(this.player, this.weapon, this.controls.sample());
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
    if (event?.repeat) return;
    if (this.phase === "resting") {
      if (this.run.closeShop(this.run.offerId)) {
        this.panel.hide();
        this.finishRest();
      }
      return;
    }
    if (this.phase === "exploring") {
      this.phase = "paused";
      this.stopInput();
      this.tweens.pauseAll();
      this.music?.pause();
      this.hud.showPause(() => this.togglePause(), this.restart, this.menu);
    } else if (this.phase === "paused") {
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
