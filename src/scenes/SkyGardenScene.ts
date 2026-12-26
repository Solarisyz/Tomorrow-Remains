import Phaser from "phaser";
import skyGardenCombatUrl from "../assets/audio/battle/sky-garden-combat.mp3";
import { CombatController } from "../combat/CombatController";
import { CombatView } from "../combat/CombatView";
import { DamageResolver } from "../combat/DamageResolver";
import { RunState } from "../upgrades/RunState";
import { BuildPanel } from "../ui/BuildPanel";
import { combatConfig } from "../config/combat";
import gameConfig from "../config/game.json";
import {
  gardenArrival, gardenCameraLagMs, gardenCenter, gardenCombat as rules,
  gardenMonsterAction, skyGardenMaps, type GardenMonsterKind,
} from "../config/skyGarden";
import { sounds } from "../core/assets";
import { AudioManager } from "../core/AudioManager";
import type { Point } from "../core/contracts";
import { initialFacing } from "../core/inputState";
import { InputManager } from "../core/InputManager";
import { restartKey } from "../core/keyBindings";
import { GardenAttackCadence } from "../enemies/GardenAttackCadence";
import { GardenAwareness } from "../enemies/GardenAwareness";
import { GardenMonster } from "../enemies/GardenMonster";
import { GardenSporeVolleys } from "../enemies/GardenSporeVolleys";
import { SkyGardenMap } from "../levels/SkyGardenMap";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { skyGardenDialogue, type StoryLine } from "../story/chapterOne";
import { ExpeditionHud } from "../ui/ExpeditionHud";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

type Phase = "entering" | "arrivalDialogue" | "warning" | "combat" | "clearing" | "reward" | "exit" | "complete" | "failed";
type Stage = { stage?: number; run?: RunState; fromPrologue?: boolean };

export class SkyGardenScene extends Phaser.Scene {
  private stage = 0;
  private phase: Phase = "warning";
  private fromPrologue = false;
  private wave = 0;
  private timeMs = 0;
  private deadline = 0;
  private paused = false;
  private leaving = false;
  private tutorial = 0;
  private captionUntil = 0;
  private protectedUntil = 0;
  private monsters: GardenMonster[] = [];
  private cadence = new GardenAttackCadence();
  private awareness = new GardenAwareness();
  private player!: PlaceholderPlayer;
  private combat!: CombatController;
  private view!: CombatView;
  private panel!: BuildPanel;
  private run!: RunState;
  private get health() { return this.run.hp; }
  private weapon!: WeaponMount;
  private map!: SkyGardenMap;
  private hud!: ExpeditionHud;
  private controls!: InputManager;
  private monstersGroup!: Phaser.Physics.Arcade.Group;
  private spores!: GardenSporeVolleys;
  private grounds!: Phaser.GameObjects.Graphics;
  private exitName!: Phaser.GameObjects.Text;
  private audio!: AudioManager;
  private battleMusic?: Phaser.Sound.BaseSound;

  constructor() {
    super(sceneKeys.skyGarden);
  }

  preload(): void {
    if (!this.cache.audio.exists(sounds.skyGardenCombat)) {
      this.load.audio(sounds.skyGardenCombat, skyGardenCombatUrl);
    }
  }

  create(data: Stage = {}): void {
    this.stage = data.stage ?? 0;
    this.fromPrologue = this.stage === 0 && !data.run && data.fromPrologue === true;
    this.wave = 0;
    this.timeMs = 0;
    this.audio = new AudioManager(this);
    this.battleMusic = undefined;
    this.paused = false;
    this.leaving = false;
    this.tutorial = 0;
    this.captionUntil = 0;
    this.protectedUntil = 0;
    this.monsters = [];
    const { name, tiles, entry } = this.stageMap;
    this.map = new SkyGardenMap(this, tiles, this.stage);
    this.player = new PlaceholderPlayer(this);
    const spawn = gardenCenter(entry);
    this.player.body.reset(spawn.x, spawn.y);
    this.cameras.main.setBounds(0, 0, this.map.viewWidth, this.map.viewHeight);
    this.centerCamera(1);
    this.run = data.run ?? new RunState();
    if (!data.run) {
      const extra = rules.health - this.run.stats.value.hp;
      this.run.stats.set("garden", { hp: extra });
      this.health.resize(rules.health, Math.max(0, extra));
    }
    if (this.fromPrologue) {
      this.run.choices = [gardenArrival.skill];
      this.run.choose(this.run.offerId, { id: gardenArrival.skill });
    }
    this.physics.world.resume();
    this.weapon = new WeaponMount(this, gameConfig.player.weaponOffset);
    this.monstersGroup = this.physics.add.group();
    this.spores = new GardenSporeVolleys(this);
    this.physics.add.collider(this.player.collider, this.map.walls);
    this.physics.add.collider(this.monstersGroup, this.map.walls);
    this.grounds = this.add.graphics().setDepth(-3);
    const gate = gardenCenter(this.stageMap.exit);
    this.exitName = this.add.text(gate.x, gate.y - 12, this.lastStage ? "教学楼通路" : "通往下一区域", {
      color: "#ebfdff", backgroundColor: "#183951", fontFamily: "Microsoft YaHei, sans-serif",
      fontSize: "13px", padding: { x: 8, y: 4 },
    }).setOrigin(0.5, 1).setDepth(6).setVisible(false);
    this.hud = new ExpeditionHud(this, name, `空中庭院    ${this.stage + 1} / ${skyGardenMaps.length}`);
    this.hud.setHealth(this.health.state);
    this.controls = new InputManager(this);
    this.combat = this.makeCombat();
    this.view = new CombatView(this, this.combat, false, 104);
    this.panel = new BuildPanel(this, this.run, () => this.continueInvestigation(),
      { kind: "garden", name, last: this.lastStage });
    this.input.keyboard?.on("keydown-ESC", this.togglePause, this)
      .on(`keydown-${restartKey}`, this.restart, this).on("keydown-M", this.menu, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.view.render(this.player, this.weapon, this.controls.sample());
    this.cameras.main.fadeIn(300, 27, 66, 94);
    if (this.fromPrologue) {
      this.playArrivalRun();
      return;
    }
    this.startWarning(this.stage === 0 ? rules.firstWarningMs : rules.spawnWarningMs);
    if (this.run.phase === "opening") {
      this.physics.world.pause();
      this.panel.select();
    } else if (this.stageMap.waves[0].length > 1) {
      this.hud.setPrompt("沿泳池调查左上、右上和中右下的三处敌群");
    }
  }

  private playArrivalRun(): void {
    this.phase = "entering";
    this.hud.setStatus("抵达庭院");
    this.physics.world.pause();
    // 入场起点在物理边界外，停步后恢复正常的地图碰撞边界。
    const body = this.player.body.setCollideWorldBounds(false);
    const stop = gardenCenter(gardenArrival.stop);
    const path = { y: this.scale.gameSize.height + gardenArrival.offscreenOffset };
    const running = { ...this.controls.sample(), move: initialFacing };
    const renderRun = () => {
      body.reset(stop.x, path.y);
      this.view.render(this.player, this.weapon, running);
    };
    renderRun();
    this.tweens.add({
      targets: path, y: stop.y, delay: 220, duration: gardenArrival.runMs, ease: "Sine.InOut",
      onUpdate: renderRun,
      onComplete: () => {
        if (this.leaving) return;
        body.setCollideWorldBounds(true).reset(stop.x, stop.y);
        this.controls.reset();
        this.view.render(this.player, this.weapon, this.controls.sample());
        this.phase = "arrivalDialogue";
        this.scene.launch(sceneKeys.story, { section: "gardenArrival", resumeGarden: this.finishArrival });
        this.scene.bringToTop(sceneKeys.story);
      },
    });
  }

  private readonly finishArrival = (): void => {
    if (this.leaving || this.phase !== "arrivalDialogue") return;
    this.startWarning(rules.firstWarningMs);
    this.continueInvestigation();
  };

  private makeCombat() {
    const damage = new DamageResolver(Math.random, hit => {
      this.events.emit("combat:hit", hit);
      if (this.monsters.some(enemy => enemy.id === hit.targetId)) this.view.hitStop.request(hit);
    });
    const combat = new CombatController(undefined, this.run, damage);
    combat.skills.blocked = point => this.map.blocked(point);
    return combat;
  }

  private continueInvestigation(): void {
    this.controls.reset();
    this.physics.world.resume();
    this.hud.setHealth(this.health.state);
    if (this.phase === "reward") {
      this.phase = "exit";
      this.exitName.setVisible(true);
      this.hud.setPrompt(this.lastStage ? "前往北侧教学楼通路" : "前往发光的区域出口");
      this.hud.setStatus("出口已开启");
      if (this.lastStage) this.showCaption(skyGardenDialogue.exit, 6500);
      else if (this.stage === 0 && !this.fromPrologue) this.showCaption(skyGardenDialogue.echo, 4300);
    } else {
      this.hud.setPrompt("W A S D 移动与转向   ·   左键朝鼠标挥剑   ·   Space / Shift 闪避");
      if (!this.fromPrologue) this.showCaption(skyGardenDialogue.entry, 4700);
    }
  }

  update(_time: number, delta: number): void {
    if (this.view.hitStop.frozen) return;
    if (this.paused || this.leaving || this.arrivalInProgress || this.run.phase === "opening") return;
    this.timeMs += Math.min(delta, 50);
    if (this.captionUntil && this.timeMs >= this.captionUntil) {
      this.captionUntil = 0;
      this.hud.setCaption();
    }
    if (this.phase === "clearing") {
      if (this.timeMs >= this.deadline) this.showReward();
      return;
    }
    if (this.phase === "reward" || this.phase === "failed" || this.phase === "complete") return;
    this.centerCamera(1 - Math.exp(-delta / gardenCameraLagMs));
    this.updatePlayer(Math.min(delta / 1000, combatConfig.maxDelta));
    this.updateTutorial();
    this.grounds.clear();
    this.drawExit();

    if (this.phase === "warning") {
      if (this.timeMs >= this.deadline) this.spawnWave();
      else this.drawWarning();
    }
    if (this.phase === "combat") this.updateMonsters();
    if (this.phase === "exit" && Phaser.Math.Distance.BetweenPoints(
      this.player.position, gardenCenter(this.stageMap.exit),
    ) < rules.exitRadius) this.advance();
  }

  private get stageMap() { return skyGardenMaps[this.stage]; }
  private get lastStage() { return this.stage === skyGardenMaps.length - 1; }
  private get arrivalInProgress() { return this.phase === "entering" || this.phase === "arrivalDialogue"; }

  private centerCamera(progress: number): void {
    const camera = this.cameras.main;
    const { x, y } = this.player.position;
    const left = Phaser.Math.Clamp(x - camera.width / 2, 0, this.map.viewWidth - camera.width);
    const top = Phaser.Math.Clamp(y - camera.height / 2, 0, this.map.viewHeight - camera.height);
    camera.setScroll(Phaser.Math.Linear(camera.scrollX, left, progress),
      Phaser.Math.Linear(camera.scrollY, top, progress));
  }

  private updatePlayer(dt: number): void {
    const origin = this.player.position;
    const input = this.controls.sample();
    const world = this.physics.world;
    const { skills, dodgeDirection } = this.combat;
    const combatDt = dodgeDirection || skills.cast?.id === "dash" ? world.stepsLastFrame / world.fps : dt;
    const attacking = this.combat.attack || skills.cast || skills.bolts.length;
    const targets = attacking ? [
      ...this.monsters.filter(target => this.map.lineClear(origin, target.position)),
      ...this.map.visibleObstacles(origin),
    ] : [];
    this.combat.update(combatDt, input, origin, targets);
    this.view.render(this.player, this.weapon, input, dt);
    if (!this.view.feedback.playerImpact.active && !this.combat.isInvulnerable && this.timeMs < this.protectedUntil) {
      this.player.sprite.setAlpha(Math.floor(this.timeMs / 65) % 2 ? 0.64 : 1);
    }
    this.hud.setDodge(this.combat.dodgeDirection ? this.combat.elapsed / combatConfig.dodgeDuration
      : Number(this.combat.state === "idle" || this.combat.canCancel || skills.recovery));
  }

  private updateMonsters(): void {
    if (this.monsters.some(monster => monster.defeated)) {
      this.monsters = this.monsters.filter(monster => !monster.defeated);
      this.showCount(this.monsters.length);
    }
    if (this.monsters.length === 0) {
      this.clearWave();
      return;
    }
    const player = this.player.position;
    this.map.navigation.track(player);
    this.awareness.update(this.timeMs, player, this.monsters, (from, to) => this.map.lineClear(from, to));
    const updateOrder = [...this.monsters].sort((a, b) => a.lastWindup - b.lastWindup);
    for (const monster of updateOrder) {
      monster.update(
        this.timeMs, this.awareness.isAlert(monster.group), player, this.map, this.monsters,
        this.requestWindup, this.spores, this.hurtPlayer,
      );
      if (this.health.state.current === 0) {
        this.finish(false);
        return;
      }
    }
    this.spores.update(this.timeMs, player, this.map, this.hurtPlayer);
    if (this.health.state.current === 0) this.finish(false);
  }

  private readonly combatClock = (): number => this.timeMs;

  private readonly requestWindup = (kind: GardenMonsterKind, group: number): boolean =>
    this.cadence.request(kind, group, this.timeMs);

  private readonly onEnemyHit = (position: Point, amount: number): void => {
    this.view.feedback.hit(position, amount, this.combat.comboIndex === 3);
  };

  private readonly hurtPlayer = (damage: number, sourceId: string, source: Point): void => {
    if (this.combat.isInvulnerable || this.timeMs < this.protectedUntil) return;
    const hit = this.run.receiveDamage(this.combat.damage, damage, sourceId);
    if (!hit || !(hit.applied || hit.absorbed)) return;
    this.protectedUntil = this.timeMs + rules.hitProtectionMs;
    this.view.receiveHit(source, this.player, this.weapon, hit.applied === 0);
    this.hud.setHealth(hit.health);
  };

  private startWarning(duration: number): void {
    this.phase = "warning";
    this.deadline = this.timeMs + duration;
    this.hud.setStatus(`波次 ${this.wave + 1} / ${this.stageMap.waves.length}   ·   异种即将出现`);
  }

  private drawWarning(): void {
    const pulse = 0.46 + 0.2 * Math.sin(this.timeMs / 115);
    for (const [, c, r] of this.stageMap.waves[this.wave].flat()) {
      const at = gardenCenter([c, r]);
      this.grounds.fillStyle(0x874daf, 0.2).fillCircle(at.x, at.y, 22);
      this.grounds.lineStyle(3, 0x7c469e, pulse + 0.23).strokeCircle(at.x, at.y, 23);
      this.grounds.lineStyle(2, 0xb565bf, pulse).strokeCircle(at.x, at.y, 30);
    }
  }

  private spawnWave(): void {
    const groups = this.stageMap.waves[this.wave];
    this.cadence = new GardenAttackCadence();
    this.awareness = new GardenAwareness();
    this.monsters = groups.flatMap((spawns, group) => spawns.map(([kind, c, r], index) => {
      const at = gardenCenter([c, r]);
      const enemy = new GardenMonster(this, `${this.wave}-${group}-${index}`, kind, at, index, this.combatClock, group,
        (position, amount) => {
          this.awareness.alert(group, this.timeMs);
          this.onEnemyHit(position, amount);
        });
      this.monstersGroup.add(enemy.collider);
      return enemy;
    }));
    this.phase = "combat";
    this.battleMusic ??= this.audio.play(sounds.skyGardenCombat, 0.55, true);
    this.showCount(this.monsters.length);
  }

  private showCount(count: number): void {
    this.hud.setStatus(`波次 ${this.wave + 1} / ${this.stageMap.waves.length}   ·   异种 ${count}`);
  }

  private clearWave(): void {
    this.spores.clear();
    if (this.wave + 1 < this.stageMap.waves.length) {
      this.wave++;
      this.startWarning(rules.spawnWarningMs);
      return;
    }
    this.phase = "clearing";
    this.deadline = this.timeMs + gardenMonsterAction.deathMs;
    this.fadeBattleMusic();
    this.stopPlayerCombat();
    this.hud.setStatus("区域已清空");
    this.hud.setPrompt("");
  }

  private showReward(): void {
    this.phase = "reward";
    this.physics.world.pause();
    this.hud.setCaption();
    this.run.clear(this.stage + 1, { preserveEffects: true });
    this.panel.reward();
  }

  private drawExit(): void {
    const { x, y } = gardenCenter(this.stageMap.exit);
    const open = this.phase === "exit";
    const pulse = open ? 0.65 + 0.25 * Math.sin(this.timeMs / 190) : 0.38;
    const color = open ? 0x087e86 : 0x557391;
    this.grounds.fillStyle(open ? 0x66f9e2 : 0x7da3bd, pulse).fillCircle(x, y, 23);
    this.grounds.lineStyle(3, color, 0.88).strokeCircle(x, y, 23);
    this.grounds.lineStyle(3, color).lineBetween(x - 9, y + 4, x, y - 6).lineBetween(x, y - 6, x + 9, y + 4);
  }

  private updateTutorial(): void {
    if (this.stage !== 0 || this.phase === "exit" || this.tutorial === 2) return;
    if (this.wave === 1) {
      this.tutorial = 2;
      this.hud.setPrompt("晶爪兽会沿红线冲刺   ·   横移或按 Space 闪避");
    } else if (this.tutorial === 0 && this.timeMs >= 5400) {
      this.tutorial = 1;
      this.hud.setPrompt("鼠标指向异种，逐次点击左键连击   ·   横移躲开浮游体的橙色弹撞路线");
    }
  }

  private showCaption(line: StoryLine, duration: number): void {
    this.hud.setCaption(line);
    this.captionUntil = this.timeMs + duration;
  }

  private advance(): void {
    if (this.lastStage) {
      this.finish(true);
      return;
    }
    this.leaving = true;
    this.player.body.stop();
    this.controls.reset();
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.restart({ stage: this.stage + 1, run: this.run });
    });
    this.cameras.main.fadeOut(230, 26, 66, 94);
  }

  private finish(success: boolean): void {
    if (!success) this.run.phase = "ended";
    this.phase = success ? "complete" : "failed";
    this.spores.clear();
    this.fadeBattleMusic();
    this.stopPlayerCombat();
    this.physics.world.pause();
    this.grounds.clear();
    this.hud.setPrompt("");
    this.hud.setStatus(success ? "数据已上传" : "出勤中止");
    this.hud.showGardenResult(success, this.restart, this.menu, this.enterSchool);
  }

  private stopPlayerCombat(): void {
    const { facing } = this.combat;
    this.controls.reset();
    this.combat = this.makeCombat();
    this.view.combat = this.combat;
    this.combat.facing = facing;
    this.view.hitStop.reset();
    this.view.feedback.reset();
    this.view.render(this.player, this.weapon, this.controls.sample());
    this.hud.setDodge(1);
  }

  private fadeBattleMusic(): void {
    const { audio, battleMusic } = this;
    this.battleMusic = undefined;
    if (battleMusic && "volume" in battleMusic) {
      this.tweens.add({ targets: battleMusic, volume: 0, duration: 280, onComplete: () => audio.destroy() });
    }
  }

  private togglePause(event?: KeyboardEvent): void {
    if (event?.repeat || this.leaving || this.arrivalInProgress || this.run.phase === "opening" || this.phase === "reward"
      || this.phase === "failed" || this.phase === "complete") return;
    this.paused = !this.paused;
    if (!this.combat.stunned) this.player.body.stop();
    this.controls.reset();
    if (this.paused) {
      this.battleMusic?.pause();
      this.physics.world.pause();
      this.tweens.pauseAll();
      this.hud.showPause(() => this.togglePause(), this.restart, this.menu,
        () => this.panel.stats(() => this.panel.hide()));
    } else {
      this.battleMusic?.resume();
      this.panel.hide();
      this.hud.closeModal();
      if (this.combat.dodgeDirection) {
        const { x, y } = this.combat.dodgeDirection;
        const speed = this.run.stats.value.speed * combatConfig.dodgeSpeedMultiplier;
        this.player.body.setVelocity(x * speed, y * speed);
      }
      const velocity = this.combat.skills.movement?.velocity;
      if (velocity) this.player.body.setVelocity(velocity.x, velocity.y);
      this.physics.world.resume();
      this.tweens.resumeAll();
    }
  }

  private readonly enterSchool = (): void => {
    if (this.leaving || this.phase !== "complete") return;
    this.leaving = true;
    this.scene.start(sceneKeys.floatingSchool, { run: this.run });
  };

  private readonly restart = (event?: KeyboardEvent): void => {
    if (event?.repeat || this.leaving) return;
    this.leaving = true;
    this.scene.restart({ stage: 0 });
  };

  private readonly menu = (event?: KeyboardEvent): void => {
    if (event?.repeat || this.leaving) return;
    this.leaving = true;
    this.scene.start(sceneKeys.menu);
  };

  private shutdown(): void {
    if (this.phase === "arrivalDialogue") this.scene.stop(sceneKeys.story);
    this.audio.destroy();
    this.controls.destroy();
    this.input.keyboard?.off("keydown-ESC", this.togglePause, this)
      .off(`keydown-${restartKey}`, this.restart, this).off("keydown-M", this.menu, this);
  }
}
