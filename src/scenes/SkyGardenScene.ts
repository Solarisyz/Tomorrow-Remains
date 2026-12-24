import Phaser from "phaser";
import skyGardenCombatUrl from "../assets/audio/battle/sky-garden-combat.mp3";
import gameConfig from "../config/game.json";
import {
  gardenCameraLagMs, gardenCenter, gardenCombat as rules, gardenGroupWakeRange, skyGardenMaps,
} from "../config/skyGarden";
import { sounds } from "../core/assets";
import { AudioManager } from "../core/AudioManager";
import type { InputSnapshot, Point } from "../core/contracts";
import { Health } from "../core/Health";
import { InputManager } from "../core/InputManager";
import { restartKey } from "../core/keyBindings";
import { GardenMonster } from "../enemies/GardenMonster";
import { SkyGardenMap } from "../levels/SkyGardenMap";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { skyGardenDialogue, type StoryLine } from "../story/chapterOne";
import { SkyGardenHud } from "../ui/SkyGardenHud";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

type Phase = "warning" | "combat" | "reward" | "exit" | "complete" | "failed";
type Stage = { stage?: number; health?: number };

export class SkyGardenScene extends Phaser.Scene {
  private stage = 0;
  private phase: Phase = "warning";
  private wave = 0;
  private timeMs = 0;
  private deadline = 0;
  private paused = false;
  private leaving = false;
  private tutorial = 0;
  private captionUntil = 0;
  private dodgeUntil = 0;
  private nextDodge = 0;
  private protectedUntil = 0;
  private strikeAt = 0;
  private nextStrike = 0;
  private strikeAngle = 0;
  private dashDirection: Point = { x: 1, y: 0 };
  private monsters: GardenMonster[] = [];
  private readonly awakeGroups = new Set<number>();
  private player!: PlaceholderPlayer;
  private health!: Health;
  private weapon!: WeaponMount;
  private map!: SkyGardenMap;
  private hud!: SkyGardenHud;
  private controls!: InputManager;
  private monstersGroup!: Phaser.Physics.Arcade.Group;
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

  create(data: Stage): void {
    this.stage = data.stage ?? 0;
    this.wave = 0;
    this.timeMs = 0;
    this.audio = new AudioManager(this);
    this.battleMusic = undefined;
    this.paused = false;
    this.leaving = false;
    this.tutorial = 0;
    this.captionUntil = 0;
    this.dodgeUntil = this.nextDodge = this.protectedUntil = this.strikeAt = this.nextStrike = 0;
    this.monsters = [];
    this.awakeGroups.clear();
    const { name, tiles, entry } = this.stageMap;
    this.map = new SkyGardenMap(this, tiles, this.stage);
    this.player = new PlaceholderPlayer(this);
    const spawn = gardenCenter(entry);
    this.player.body.reset(spawn.x, spawn.y);
    this.cameras.main.setBounds(0, 0, this.map.viewWidth, this.map.viewHeight);
    this.centerCamera(1);
    this.health = new Health(rules.health);
    if (data.health !== undefined) this.health.takeDamage({ amount: rules.health - data.health });
    this.weapon = new WeaponMount(this, gameConfig.player.weaponOffset);
    this.monstersGroup = this.physics.add.group();
    this.physics.add.collider(this.player.collider, this.map.walls);
    this.physics.add.collider(this.monstersGroup, this.map.walls);
    this.grounds = this.add.graphics().setDepth(-3);
    const gate = gardenCenter(this.stageMap.exit);
    this.exitName = this.add.text(gate.x, gate.y - 12, this.lastStage ? "教学楼通路" : "通往下一区域", {
      color: "#ebfdff", backgroundColor: "#183951", fontFamily: "Microsoft YaHei, sans-serif",
      fontSize: "13px", padding: { x: 8, y: 4 },
    }).setOrigin(0.5, 1).setDepth(6).setVisible(false);
    this.hud = new SkyGardenHud(this, name, this.stage + 1, skyGardenMaps.length);
    this.hud.setHealth(this.health.state);
    this.controls = new InputManager(this);
    this.input.keyboard?.on("keydown-ESC", this.togglePause, this)
      .on(`keydown-${restartKey}`, this.restart, this).on("keydown-M", this.menu, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.syncPlayer(this.controls.sample(this.player.position));
    this.startWarning(this.stage === 0 ? rules.firstWarningMs : rules.spawnWarningMs);
    this.cameras.main.fadeIn(300, 27, 66, 94);
    if (this.stage === 0) {
      this.hud.setPrompt("W A S D 移动   ·   鼠标瞄准   ·   左键挥剑   ·   Space 闪避");
      this.showCaption(skyGardenDialogue.entry, 4700);
    } else if (this.stageMap.waves[0].length > 1) {
      this.hud.setPrompt("沿泳池调查左上、右上和中右下的三处敌群");
    }
  }

  update(_time: number, delta: number): void {
    if (this.paused || this.leaving) return;
    this.timeMs += Math.min(delta, 50);
    if (this.captionUntil && this.timeMs >= this.captionUntil) {
      this.captionUntil = 0;
      this.hud.setCaption();
    }
    if (this.phase === "reward" || this.phase === "failed" || this.phase === "complete") return;
    this.centerCamera(1 - Math.exp(-delta / gardenCameraLagMs));
    const input = this.controls.sample(this.player.position);
    this.updatePlayer(input);
    this.updateTutorial();
    this.grounds.clear();
    this.drawExit();

    if (this.phase === "warning") {
      if (this.timeMs >= this.deadline) this.spawnWave();
      else this.drawWarning();
    }
    if (this.phase === "combat") {
      const player = this.player.position;
      this.map.trackPlayer(player);
      for (const monster of this.monsters) {
        if (!this.awakeGroups.has(monster.group)
          && Phaser.Math.Distance.BetweenPoints(player, monster.position) <= gardenGroupWakeRange
          && this.map.lineClear(player, monster.position)) this.awakeGroups.add(monster.group);
      }
      for (const monster of this.monsters) {
        if (!this.awakeGroups.has(monster.group)) continue;
        monster.update(this.timeMs, player, this.map, this.monsters, this.hurtPlayer);
        if (this.health.state.current === 0) {
          this.finish(false);
          return;
        }
      }
      if (this.monsters.length === 0) this.clearWave();
    }
    if (this.phase === "exit" && Phaser.Math.Distance.BetweenPoints(
      this.player.position, gardenCenter(this.stageMap.exit),
    ) < rules.exitRadius) this.advance();
  }

  private get stageMap() { return skyGardenMaps[this.stage]; }
  private get lastStage() { return this.stage === skyGardenMaps.length - 1; }

  private centerCamera(progress: number): void {
    const camera = this.cameras.main;
    const { x, y } = this.player.position;
    const left = Phaser.Math.Clamp(x - camera.width / 2, 0, this.map.viewWidth - camera.width);
    const top = Phaser.Math.Clamp(y - camera.height / 2, 0, this.map.viewHeight - camera.height);
    camera.setScroll(Phaser.Math.Linear(camera.scrollX, left, progress),
      Phaser.Math.Linear(camera.scrollY, top, progress));
  }

  private updatePlayer(input: InputSnapshot): void {
    const now = this.timeMs;
    if (input.buttons.dodge.pressed && now >= this.nextDodge) {
      const { x, y } = input.move;
      this.dashDirection = x || y ? input.move : input.aim;
      this.dodgeUntil = now + rules.dodgeDurationMs;
      this.nextDodge = now + rules.dodgeCooldownMs;
      if (this.strikeAt) {
        this.strikeAt = 0;
        this.nextStrike = this.dodgeUntil;
      }
    }
    const dashing = now < this.dodgeUntil;
    this.player.move(dashing ? { ...input, move: this.dashDirection } : input);
    if (dashing) {
      this.player.body.setVelocity(this.dashDirection.x * rules.dodgeSpeed, this.dashDirection.y * rules.dodgeSpeed);
    } else if ((input.buttons.attack.held || input.buttons.attack.pressed) && now >= this.nextStrike) {
      this.strikeAngle = Math.atan2(input.aim.y, input.aim.x);
      this.strikeAt = now + rules.swordWindupMs;
      this.nextStrike = now + rules.swordCycleMs;
    }
    this.syncPlayer(input);
    if (this.strikeAt && now >= this.strikeAt) {
      this.strikeAt = 0;
      this.strike();
    }
    this.hud.setDodge(Phaser.Math.Clamp(1 - (this.nextDodge - now) / rules.dodgeCooldownMs, 0, 1));
  }

  private syncPlayer(input: InputSnapshot): void {
    const origin = this.player.position;
    this.player.syncVisual(input.aim);
    if (this.timeMs < this.dodgeUntil) this.player.sprite.setAlpha(0.56);
    else this.player.sprite.setAlpha(this.timeMs < this.protectedUntil && Math.floor(this.timeMs / 65) % 2 ? 0.64 : 1);
    this.weapon.update(origin, input.aim, this.player.weaponGrip);
    if (this.strikeAt) this.weapon.sprite.setRotation(this.strikeAngle - 0.62);
    else if (this.nextStrike - this.timeMs > rules.swordCycleMs - rules.swordWindupMs - 120) {
      this.weapon.sprite.setRotation(this.strikeAngle + 0.53);
    }
  }

  private strike(): void {
    const origin = this.player.position;
    const { swordReach, swordHalfAngle, swordDamage } = rules;
    const damage = { amount: swordDamage, sourceId: "sky-garden-sword" };
    const swing = this.add.graphics().setDepth(4);
    swing.lineStyle(12, 0x1aaee1, 0.65).beginPath()
      .arc(origin.x, origin.y, swordReach - 12, this.strikeAngle - swordHalfAngle, this.strikeAngle + swordHalfAngle)
      .strokePath();
    swing.lineStyle(4, 0xe6ffff, 1).beginPath()
      .arc(origin.x, origin.y, swordReach - 7, this.strikeAngle - swordHalfAngle, this.strikeAngle + swordHalfAngle)
      .strokePath();
    this.tweens.add({ targets: swing, alpha: 0, duration: 145, onComplete: () => swing.destroy() });
    const remaining: GardenMonster[] = [];
    for (const monster of this.monsters) {
      const { x, y } = monster.position;
      if (this.inSwordRange(origin, monster.position)
        && this.map.lineClear(origin, monster.position)) {
        const { defeated } = monster.takeDamage(damage);
        const sparks = this.add.graphics().setDepth(7);
        sparks.lineStyle(3, 0xfff0ac).lineBetween(x - 13, y - 17, x + 5, y - 33);
        sparks.lineStyle(2, 0xd2fcff).lineBetween(x + 5, y - 12, x + 15, y - 19);
        this.tweens.add({ targets: sparks, alpha: 0, duration: 185, onComplete: () => sparks.destroy() });
        if (defeated) {
          monster.destroy();
          continue;
        }
      }
      remaining.push(monster);
    }
    if (remaining.length !== this.monsters.length && this.phase === "combat") this.showCount(remaining.length);
    this.monsters = remaining;
    this.map.damageObstacles(origin, position => this.inSwordRange(origin, position), damage);
  }

  private inSwordRange(origin: Point, target: Point): boolean {
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const distance = Math.hypot(dx, dy);
    const angle = Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - this.strikeAngle);
    return distance <= rules.swordReach && (distance <= 25 || Math.abs(angle) <= rules.swordHalfAngle);
  }

  private readonly hurtPlayer = (damage: number): void => {
    if (this.timeMs < this.dodgeUntil || this.timeMs < this.protectedUntil) return;
    this.protectedUntil = this.timeMs + rules.hitProtectionMs;
    this.hud.setHealth(this.health.takeDamage({ amount: damage }).health);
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
    this.awakeGroups.clear();
    if (groups.length === 1) this.awakeGroups.add(0);
    this.monsters = groups.flatMap((spawns, group) => spawns.map(([kind, c, r], index) => {
      const at = gardenCenter([c, r]);
      const enemy = new GardenMonster(this, `${this.wave}-${group}-${index}`, kind, at, index, this.timeMs, group);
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
    if (this.wave + 1 < this.stageMap.waves.length) {
      this.wave++;
      this.startWarning(rules.spawnWarningMs);
      return;
    }
    this.phase = "reward";
    this.fadeBattleMusic();
    this.player.body.stop();
    this.controls.reset();
    this.strikeAt = this.dodgeUntil = 0;
    this.syncPlayer(this.controls.sample(this.player.position));
    this.hud.setStatus("区域已清空");
    this.hud.setPrompt("");
    if (this.stage === 0) this.showCaption(skyGardenDialogue.echo, 4300);
    this.hud.showReward(() => {
      if (this.phase !== "reward") return;
      this.controls.reset();
      this.hud.closeModal();
      this.phase = "exit";
      this.exitName.setVisible(true);
      this.hud.setPrompt(this.lastStage ? "前往北侧教学楼通路" : "前往发光的区域出口");
      this.hud.setStatus("出口已开启");
      if (this.lastStage) this.showCaption(skyGardenDialogue.exit, 6500);
    });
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
      this.hud.setPrompt("靠近浮游体，朝它挥剑   ·   离开橙色预警圈");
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
      this.scene.restart({ stage: this.stage + 1, health: this.health.state.current });
    });
    this.cameras.main.fadeOut(230, 26, 66, 94);
  }

  private finish(success: boolean): void {
    this.phase = success ? "complete" : "failed";
    this.fadeBattleMusic();
    this.controls.reset();
    this.physics.world.pause();
    this.grounds.clear();
    this.hud.setPrompt("");
    this.hud.setStatus(success ? "数据已上传" : "出勤中止");
    this.hud.showResult(success, this.restart, this.menu);
  }

  private fadeBattleMusic(): void {
    const { audio, battleMusic } = this;
    this.battleMusic = undefined;
    if (battleMusic && "volume" in battleMusic) {
      this.tweens.add({ targets: battleMusic, volume: 0, duration: 280, onComplete: () => audio.destroy() });
    }
  }

  private togglePause(event?: KeyboardEvent): void {
    if (event?.repeat || this.leaving || this.phase === "reward"
      || this.phase === "failed" || this.phase === "complete") return;
    this.paused = !this.paused;
    this.player.body.stop();
    this.controls.reset();
    if (this.paused) {
      this.battleMusic?.pause();
      this.physics.world.pause();
      this.tweens.pauseAll();
      this.hud.showPause(() => this.togglePause(), this.restart, this.menu);
    } else {
      this.battleMusic?.resume();
      this.hud.closeModal();
      this.physics.world.resume();
      this.tweens.resumeAll();
    }
  }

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
    this.audio.destroy();
    this.controls.destroy();
    this.input.keyboard?.off("keydown-ESC", this.togglePause, this)
      .off(`keydown-${restartKey}`, this.restart, this).off("keydown-M", this.menu, this);
  }
}
