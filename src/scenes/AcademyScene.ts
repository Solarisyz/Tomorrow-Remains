import Phaser from "phaser";
import { RunState } from "../upgrades/RunState";
import { BuildPanel } from "../ui/BuildPanel";
import { DamageResolver } from "../combat/DamageResolver";
import { CombatController } from "../combat/CombatController";
import { CombatView } from "../combat/CombatView";
import { combatConfig } from "../config/combat";
import { academy } from "../config/academy";
import config from "../config/game.json";
import { textures } from "../core/assets";

import type { Point } from "../core/contracts";
import { initialFacing } from "../core/inputState";
import { InputManager } from "../core/InputManager";
import { restartKey } from "../core/keyBindings";
import { AcademyRobot } from "../enemies/AcademyRobot";
import { academyAttacks } from "../levels/AcademySlash";
import { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { AcademyHud } from "../ui/AcademyHud";
import { WeaponMount } from "../weapons/WeaponMount";
import { sceneKeys } from "./sceneKeys";

type Phase = "arrival" | "combat" | "clear" | "defeat";

export class AcademyScene extends Phaser.Scene {
  private player!: PlaceholderPlayer;
  private weapon!: WeaponMount;
  private inputManager!: InputManager;
  private run!: RunState;
  private combat!: CombatController;
  private view!: CombatView;
  private panel!: BuildPanel;
  private carrying?: RunState;
  private get health() { return this.run.hp; }
  private hud!: AcademyHud;
  private markers!: Phaser.GameObjects.Graphics;
  private enemies: AcademyRobot[] = [];
  private robots!: Phaser.Physics.Arcade.Group;
  private phase: Phase = "arrival";
  private paused = false;
  private waveIndex = 0;
  private remaining = 0;
  private elapsed = 0;
  private spawnAt = 0;
  private graceUntil = 0;

  constructor() {
    super(sceneKeys.academy);
  }

  create(): void {
    this.paused = false;
    this.waveIndex = 0;
    this.elapsed = 0;
    this.graceUntil = 0;
    this.run = this.carrying ?? new RunState();
    this.carrying = undefined;
    const { x, y, width, height } = academy.bounds;
    this.physics.world.setBounds(x, y, width, height);
    this.add.image(0, 0, textures.academy).setOrigin(0)
      .setDisplaySize(config.viewport.width, config.viewport.height).setDepth(-2);
    this.markers = this.add.graphics().setDepth(-1);
    this.player = new PlaceholderPlayer(this);
    this.player.body.reset(academy.spawn.x, academy.spawn.y);
    this.player.syncVisual(initialFacing);
    this.weapon = new WeaponMount(this, config.player.weaponOffset);
    this.weapon.update(this.player.position, initialFacing, this.player.weaponGrip);
    this.robots = this.physics.add.group({ collideWorldBounds: true });
    this.physics.add.collider(this.player.collider, this.robots);
    this.physics.add.collider(this.robots, this.robots);
    this.inputManager = new InputManager(this);
    const damage = new DamageResolver(Math.random,hit=>{
      this.events.emit("combat:hit",hit);
      if (hit.kind === "enemy" || !hit.applied) return;
      const target=this.enemies.find(e=>e.id===hit.targetId);
      if (target) {
        this.view.hitStop.request(hit);
        this.view.feedback.hit(target.position,hit.applied,hit.critical || hit.segment===3);
      }
    });
    this.combat = new CombatController(academyAttacks,this.run,damage,true);
    this.combat.skills.blocked = p => !this.physics.world.bounds.contains(p.x,p.y);
    this.view = new CombatView(this,this.combat);
    this.panel = new BuildPanel(this,this.run,()=>{
      this.inputManager.reset();
      if (this.phase === "clear") {
        if (this.run.phase === "boss") this.scene.start(sceneKeys.menu);
        else {
          this.carrying = this.run;
          this.scene.restart();
        }
      } else this.physics.world.resume();
    });
    this.hud = new AcademyHud(this, {
      stats: () => this.panel.stats(()=>this.panel.hide()),
      resume: () => this.togglePause(),
      retry: () => this.scene.restart(),
      menu: () => this.scene.start(sceneKeys.menu),
    });
    this.hud.showHealth(this.health.state);
    this.prepareWave();
    this.physics.world.resume();

    if (this.run.phase === "opening") {
      this.freeze();
      this.panel.select();
    }
    const keyboard = this.input.keyboard!;
    keyboard.addKey("ESC").on("down", () => this.togglePause());
    keyboard.addKey(restartKey).on("down", () => this.scene.restart());
    keyboard.addKey("M").on("down", () => this.scene.start(sceneKeys.menu));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.inputManager.destroy();
      this.enemies = [];
    });
  }

  update(_time: number, delta: number): void {
    if (this.view.hitStop.frozen) return;
    if (this.run.phase === "opening" || this.paused || this.phase === "clear" || this.phase === "defeat") return;
    this.elapsed += delta;
    if (this.phase === "arrival") {
      if (this.elapsed >= this.spawnAt) this.spawnWave();
      else this.drawBeacons();
    }

    const input = this.inputManager.sample(this.player.position);
    const world = this.physics.world;
    const dt = Math.min(delta/1000,combatConfig.maxDelta);
    const step = this.combat.dodgeDirection || this.combat.skills.cast?.id === "dash"
      ? world.stepsLastFrame/world.fps : dt;
    this.combat.update(step,input,this.player.position,this.enemies);
    this.view.render(this.player,this.weapon,input,dt);
    if (this.elapsed < this.graceUntil && !this.view.feedback.playerImpact.active) this.player.sprite.setAlpha(.68);
    if (this.phase !== "combat") return;

    let alive = 0;
    for (const enemy of this.enemies) {
      if (enemy.health.current === 0) continue;
      alive++;
      const damage = enemy.update(this.elapsed, this.player.position);
      if (damage > 0 && !this.combat.isInvulnerable && this.elapsed >= this.graceUntil) this.damagePlayer(damage, enemy.id, enemy.position);
      if (this.health.state.current === 0) return;
    }
    if (alive !== this.remaining) {
      this.remaining = alive;
      if (alive > 0) this.showWave(`剩余 ${alive}`);
      else this.finishWave();
    }
  }

  private prepareWave(): void {
    this.phase = "arrival";
    this.spawnAt = this.elapsed + academy.entryMs;
    this.showWave(`${academy.waves[this.waveIndex].enemy.name}即将入场`);
  }

  private drawBeacons(): void {
    const progress = 1 - (this.spawnAt - this.elapsed) / academy.entryMs;
    const color = this.waveIndex === 0 ? 0xba6638 : 0x8c4b98;
    const markers = this.markers.clear();
    for (const { x, y } of academy.waves[this.waveIndex].positions) {
      markers.fillStyle(color, 0.1 + progress * 0.2).fillCircle(x, y, 25);
      markers.lineStyle(2, color, 0.8).strokeCircle(x, y, 25).strokeCircle(x, y, 32 - 14 * progress);
      markers.lineBetween(x - 6, y, x + 6, y).lineBetween(x, y - 6, x, y + 6);
    }
  }

  private spawnWave(): void {
    this.markers.clear();
    const wave = academy.waves[this.waveIndex];
    this.enemies = wave.positions.map((position, index) =>
      new AcademyRobot(this, `wave-${this.waveIndex + 1}-${index + 1}`, wave.enemy, position));
    for (const enemy of this.enemies) this.robots.add(enemy.collider);
    this.phase = "combat";
    this.remaining = this.enemies.length;
    this.showWave(`剩余 ${this.remaining}`);
  }

  private showWave(status: string): void {
    this.hud.showWave(this.waveIndex + 1, academy.waves.length, status, academy.waves[this.waveIndex].hint);
  }

  private finishWave(): void {
    this.robots.clear(true, true);
    this.enemies = [];
    if (this.waveIndex + 1 < academy.waves.length) {
      this.waveIndex++;
      this.prepareWave();
    } else {
      this.showWave("清理完成");
      this.finish("clear");
    }
  }

  private damagePlayer(damage: number, sourceId: string, source: Point): void {
    const result = this.run.receiveDamage(this.combat.damage, damage, sourceId);
    if (!result || !(result.applied || result.absorbed)) return;
    this.graceUntil = this.elapsed + academy.playerDamageGraceMs;
    this.view.receiveHit(source, this.player, this.weapon, result.applied === 0);
    this.hud.showHealth(result.health);
    if (result.defeated) this.finish("defeat");
  }

  private finish(phase: "clear" | "defeat"): void {
    this.phase = phase;
    this.freeze();
    if (phase === "clear") {
      this.run.clear(this.run.stage);
      this.panel.reward();
    } else {
      this.run.phase = "ended";
      this.hud.showOverlay("defeat");
    }
  }

  private freeze(): void {
    this.inputManager.reset();
    if (!this.combat.stunned || !this.paused) this.player.body.setVelocity(0);
    this.physics.world.pause();
  }

  private togglePause(): void {
    if (this.run.phase === "opening" || this.phase === "clear" || this.phase === "defeat") return;
    this.paused = !this.paused;
    if (this.paused) {
      this.freeze();
      this.tweens.pauseAll();
      this.hud.showOverlay("pause");
    } else {
      this.inputManager.reset();
      this.panel.hide();
      this.hud.hideOverlay();
      this.tweens.resumeAll();
      const direction = this.combat.dodgeDirection;
      if (direction) {
        const speed = this.run.stats.value.speed * combatConfig.dodgeSpeedMultiplier;
        this.player.body.setVelocity(direction.x * speed, direction.y * speed);
      }
      const velocity = this.combat.skills.movement?.velocity;
      if (velocity) this.player.body.setVelocity(velocity.x,velocity.y);
      this.physics.world.resume();
    }
  }
}
