import Phaser from "phaser";
import roofUrl from "../assets/sky-ray/rooftop.png";
import musicUrl from "../assets/audio/battle/rapid5.mp3";
import { CombatController } from "../combat/CombatController";
import { CombatView } from "../combat/CombatView";
import { DamageResolver } from "../combat/DamageResolver";
import { combatConfig } from "../config/combat";
import gameConfig from "../config/game.json";
import { skyRay, roof } from "../config/skyRay";
import { gardenCombat } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import { audioMix } from "../core/AudioMix";
import { InputManager } from "../core/InputManager";
import { restartKey } from "../core/keyBindings";
import { SkyRay } from "../enemies/SkyRay";
import { SkyRayView } from "../enemies/SkyRayView";
import { constrain, floorPoint, polar } from "../levels/Rooftop";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { rooftopDefeat, rooftopIntro } from "../story/chapterOne";
import { cutIn, plate, navy, route, ticket, type, white, type TicketOption } from "../ui/Skyline";
import { buildSheet } from "../ui/BuildSheet";
import type { RunState } from "../upgrades/RunState";
import { ExpeditionRun } from "../upgrades/ExpeditionRun";
import { WeaponMount } from "../weapons/WeaponMount";
import type { FloatingSchoolArrival } from "./FloatingSchoolScene";
import { RooftopDefeat } from "./RooftopDefeat";
import { preloadEpilogue } from "./RooftopEpilogue";
import { StoryAudio } from "../story/StoryAudio";
import { sceneKeys } from "./sceneKeys";

const musicKey = "rooftop-rapid5";
export function preloadRoof(scene: Phaser.Scene) {
  preloadEpilogue(scene);
  if (!scene.textures.exists("rooftop-floor")) scene.load.image("rooftop-floor", roofUrl);
  if (!scene.cache.audio.exists(musicKey)) scene.load.audio(musicKey, musicUrl);
}

type Arrival = Pick<FloatingSchoolArrival, "run" | "stableReturn">;
type Phase = "battle" | "paused" | "won" | "lost" | "leaving";

export class RooftopBattleScene extends Phaser.Scene {
  private arrival!: Arrival;
  private run!: RunState;
  private player!: PlaceholderPlayer;
  private controls!: InputManager;
  private combat!: CombatController;
  private weapon!: WeaponMount;
  private view!: CombatView;
  private ray!: SkyRay;
  private art!: SkyRayView;
  private phase: Phase = "battle";
  private safeUntil = 0;
  private push?: { start: number; angle: number };
  private music?: Phaser.Sound.BaseSound;
  private floor!: Phaser.GameObjects.Image;
  private defeat?: RooftopDefeat;
  private modal?: Phaser.GameObjects.Container;
  private sheet?: Phaser.GameObjects.Container;
  private status!: (text: string) => void;
  private bars!: Phaser.GameObjects.Graphics;

  constructor() { super(sceneKeys.rooftopBattle); }

  init({ run = new ExpeditionRun("stable"), stableReturn }: Arrival = {}) {
    this.arrival = {run, stableReturn};
    this.run = run.startBossAttempt();
    this.phase = "battle";
    this.safeUntil = 0;
    this.push = undefined;
    this.modal = undefined;
    this.sheet = undefined;
    this.defeat = undefined;
  }

  preload() {
    preloadRoof(this);
  }

  create() {
    this.physics.world.resume();
    this.floor = this.add.image(640,360,"rooftop-floor").setDisplaySize(1280,720).setDepth(-5);
    this.ray = new SkyRay();
    this.art = new SkyRayView(this, this.ray);
    this.player = new PlaceholderPlayer(this);
    this.player.body.reset(roof.player.x, roof.player.y);
    this.weapon = new WeaponMount(this, gameConfig.player.weaponOffset);
    this.controls = new InputManager(this);
    this.combat = new CombatController(undefined, this.run, new DamageResolver(Math.random, (hit, position) => {
      this.events.emit("combat:hit", hit);
      if (hit.targetId === this.ray.id && hit.applied) {
        this.view.confirmHit(hit, position ?? this.ray.position);
        this.art.hit();
      }
    }));
    this.combat.skills.blocked = point => polar(point).r > roof.edge;
    this.view = new CombatView(this, this.combat);
    this.view.render(this.player, this.weapon, this.controls.sample());
    this.createHud();
    this.drawHud();
    this.art.render(this.player.position);
    this.input.keyboard?.on("keydown-ESC", this.pauseBattle)
      .on("keydown-M", this.menu).on("keydown-" + restartKey, this.restart);
    if (this.cache.audio.exists(musicKey)) {
      this.music = this.sound.add(musicKey, {loop: true, volume: 0.4});
      audioMix.attach(this.music, "music", 0.4);
      this.music.play();
    }
    this.events.once("shutdown", () => {
      this.defeat = undefined;
      this.controls.destroy();
      this.input.keyboard?.off("keydown-ESC", this.pauseBattle)
        .off("keydown-M", this.menu).off("keydown-" + restartKey, this.restart);
      this.music?.destroy();
      this.music = undefined;
    });
  }

  update(_time: number, delta: number) {
    if (this.phase === "won" && this.defeat?.update(delta)) {
      this.phase = "leaving";
      this.scene.start(sceneKeys.story, { ...this.arrival, section: "rooftopEnding" });
      return;
    }
    if (this.phase !== "battle" || this.view.hitStop.frozen) return;
    const dt = Math.min(combatConfig.maxDelta, delta / 1000);
    const { combat, player, ray, physics: { world } } = this;
    this.boundPlayer();
    const input = this.controls.sample();
    const combatDt = combat.dodgeDirection || combat.skills.cast?.id === "dash" ? world.stepsLastFrame / world.fps : dt;
    combat.update(combatDt, input, player.position, ray.targets());
    const wasImmune = ray.immune;
    ray.update(dt, player.position, this.hurt);
    if (!wasImmune && ray.immune) {
      this.displace();
      cutIn(this,"二阶段");
    }
    this.view.render(player, this.weapon, input, dt);
    if (this.safeUntil > ray.time && !this.view.feedback.playerImpact.active && !combat.isInvulnerable) {
      player.sprite.setAlpha(Math.floor(ray.time*15) % 2 ? 0.65 : 1);
    }
    this.art.render(this.player.position);
    this.drawHud();
    if (!ray.health.current || !this.run.hp.state.current) this.finish(!ray.health.current);
  }

  private boundPlayer() {
    const p = this.player.position;
    let next = constrain(p, this.ray.immune ? roof.inner : 0);
    if (this.push) {
      const t = Math.min(1, this.ray.elapsed / skyRay.pillar.pushTime);
      const {start, angle} = this.push;
      next = floorPoint(start + (skyRay.pillar.landing - start) * (1 - (1-t)**3), angle);
      if (t === 1) this.push = undefined;
    }
    if (next !== p) this.player.body.reset(next.x, next.y);
  }

  private displace() {
    const {r, angle} = polar(this.player.position);
    if (r >= roof.inner) return;
    this.push = {start: r, angle};
    const aim = { x: -Math.cos(angle), y: -Math.sin(angle) };
    this.player.body.stop();
    this.combat.stagger(aim, true);
    this.view.feedback.cancelSwing();
    this.view.feedback.playerImpact.start(aim, this.player, this.weapon, this.combat, false, false);
  }

  private readonly hurt = (amount: number, source: string, at: Point) => {
    if (this.ray.time < this.safeUntil || this.view.evadeContact(this.player, at) !== "exposed") return;
    const hit = this.combat.receiveDamage(amount, source, this.player.position);
    if (!hit || !(hit.applied || hit.absorbed)) return;
    this.safeUntil = this.ray.time + gardenCombat.hitProtectionMs / 1000;
    this.view.receiveHit(at, this.player, this.weapon, hit);
  };

  private createHud() {
    this.status = route(this,"云上天台","第一章");
    plate(this.add.graphics().setDepth(10),640,664,533,44,navy,white);
    type(this,434,664,rooftopIntro.bossName,18,"#ffd483").setDepth(11);
    this.bars = this.add.graphics().setDepth(11);
  }

  private drawHud() {
    const {ray} = this;
    const names = {
      ready: "巡空鳐", swim: "巡游", turn: "转向", settle: "转向",
      lift: "晶翼横扫", wingWarn: "晶翼横扫", sweep: "晶翼横扫", brace: "低空掠击",
      rush: "低空掠击", fold: "晶羽扇射", open: "晶羽扇射", return: "归心", pillar: "金色光柱 · 无敌",
      warn: "圆环潮汐", shock: "圆环潮汐", rest: "收势", dead: "巡空鳐消散",
    };
    const wave = ray.action === "warn" || ray.action === "shock" ? "  " + (ray.wave+1) + " / " + skyRay.tide.waves.length : "";
    this.status((ray.phase ? "Ⅱ" : "Ⅰ") + "   ·   " + names[ray.action] + wave);
    const g = this.bars.clear();
    g.fillStyle(0x3559aa).fillRect(488,657,390,14);
    g.fillStyle(ray.immune ? 0xfffee2 : ray.phase ? 0xff9225 : 0x64eaff)
      .fillRect(488,657,390*ray.health.current/ray.health.max,14);
    g.fillStyle(white).fillRect(488+390*skyRay.threshold,654,2,20);
  }

  private freeze() {
    this.player.body.stop();
    this.controls.reset();
    this.physics.world.pause();
  }

  private finish(won: boolean) {
    this.phase = won ? "won" : "lost";
    this.run.phase = "ended";
    this.freeze();
    this.music?.stop();
    if (!won) {
      this.time.delayedCall(400, () => this.dialog("挑战失败"));
      return;
    }
    const { body, skin } = this.art.finalFrame;
    // 只留下当前镜头的主体，避免 HUD、伤害数字和技能残影被一起定格。
    const keep = new Set<Phaser.GameObjects.GameObject>([this.floor, body, this.player.sprite, this.weapon.sprite]);
    this.cameras.main.ignore(this.children.list.filter(item => !keep.has(item)));
    this.defeat = new RooftopDefeat(this, this.player.position, body, skin);
    const air = new StoryAudio(this);
    air.open(0.52);
    this.time.delayedCall(rooftopDefeat.durationMs - 450, () => air.closeAir(420));
    this.events.once("shutdown", () => air.destroy());
  }

  private dialog(title: string) {
    const paused = this.phase === "paused";
    const options: TicketOption[] = [];
    if (paused) options.push(["继续战斗",this.pauseBattle],["角色属性",() => {
      this.sheet = buildSheet(this,this.run,() => this.sheet?.destroy());
    }]);
    this.modal = ticket(this,title,"T  从天台重试     /     M  返回主菜单",
      [...options,["从天台重试",this.restart],["返回主菜单",this.menu]]);
  }

  private readonly pauseBattle = (event?: KeyboardEvent) => {
    if (event?.repeat) return;
    if (this.phase === "battle") {
      this.phase = "paused";
      this.freeze();
      this.music?.pause();
      this.view.silence();
      this.tweens.pauseAll();
      this.dialog("战斗暂停");
    } else if (this.phase === "paused") {
      this.sheet?.destroy();
      this.sheet = undefined;
      this.modal?.destroy();
      this.modal = undefined;
      this.controls.reset();
      this.tweens.resumeAll();
      this.music?.resume();
      this.physics.world.resume();
      this.phase = "battle";
    }
  };

  private readonly restart = (event?: KeyboardEvent) => {
    if (event?.repeat || this.phase === "won" || this.phase === "leaving") return;
    this.phase = "leaving";
    this.scene.restart(this.arrival);
  };

  private readonly menu = (event?: KeyboardEvent) => {
    if (event?.repeat || this.phase === "leaving") return;
    this.phase = "leaving";
    this.scene.start(sceneKeys.menu);
  };
}
