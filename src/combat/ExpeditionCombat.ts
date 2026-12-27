import type Phaser from "phaser";
import { combatConfig } from "../config/combat";
import { gardenCombat } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import type { InputManager } from "../core/InputManager";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import type { ExpeditionHud } from "../ui/ExpeditionHud";
import type { RunState } from "../upgrades/RunState";
import type { WeaponMount } from "../weapons/WeaponMount";
import { CombatController } from "./CombatController";
import type { CombatTarget } from "./CombatTypes";
import { CombatView } from "./CombatView";
import { DamageResolver } from "./DamageResolver";

interface Battlefield {
  targets(origin: Point): readonly CombatTarget[];
  blocked(point: Point): boolean;
  /** 仅含敌人的战场可省略；庭院需要排除可破坏障碍。 */
  isEnemy?(id: string): boolean;
}

// 每张地图重建控制器与画面。只有 RunState 随出勤跨场景传递。
export class ExpeditionCombat {
  readonly view: CombatView;
  private protectedUntil = 0;
  private now = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly run: RunState,
    private readonly player: PlaceholderPlayer,
    private readonly weapon: WeaponMount,
    private readonly controls: InputManager,
    private readonly hud: ExpeditionHud,
    private readonly field: Battlefield,
  ) {
    this.view = new CombatView(scene, this.makeController(), false, 104);
    this.view.render(player, weapon, controls.sample());
    hud.setHealth(run.hp.state);
  }

  private makeController() {
    const damage = new DamageResolver(Math.random, (hit, position) => {
      this.scene.events.emit("combat:hit", hit);
      if (this.field.isEnemy?.(hit.targetId) !== false) this.view.confirmHit(hit, position);
    });
    const controller = new CombatController(undefined, this.run, damage);
    if (this.field.isEnemy) controller.isEnemy = this.field.isEnemy;
    controller.skills.blocked = this.field.blocked;
    return controller;
  }

  get frozen() { return this.view.hitStop.frozen; }

  update(dt: number, now: number) {
    this.now = now;
    const { scene, player, view, weapon, hud } = this;
    const c = view.combat;
    const { skills } = c;
    const input = this.controls.sample();
    const world = scene.physics.world;
    const step = c.dodgeDirection || skills.cast?.id === "dash" ? world.stepsLastFrame / world.fps : dt;
    const origin = player.position;
    const targets = c.attack || skills.needsTargets ? this.field.targets(origin) : [];
    const hp = this.run.hp.state.current;
    c.update(step, input, origin, targets);
    if (hp !== this.run.hp.state.current) hud.setHealth(this.run.hp.state);
    view.render(player, weapon, input, dt);
    if (!view.feedback.playerImpact.active && !c.isInvulnerable && now < this.protectedUntil) {
      player.sprite.setAlpha(Math.floor(now / 65) % 2 ? 0.64 : 1);
    }
    hud.setDodge(c.dodgeDirection ? c.elapsed / combatConfig.dodgeDuration
      : Number(c.state === "idle" || c.canCancel || skills.recovery));
  }

  readonly hurtPlayer = (damage: number, sourceId: string, source: Point) => {
    const { combat } = this.view;
    if (damage <= 0 || this.now < this.protectedUntil) return;
    const defense = this.view.evadeContact(this.player, source);
    if (defense === "counter" || defense === "perfect") this.hud.setHealth(this.run.hp.state);
    if (defense !== "exposed") return;
    const hit = combat.receiveDamage(damage, sourceId, this.player.position);
    if (!hit || !(hit.applied || hit.absorbed)) return;
    this.protectedUntil = this.now + gardenCombat.hitProtectionMs;
    this.view.receiveHit(source, this.player, this.weapon, hit);
    this.hud.setHealth(hit.health);
  };

  stop(keepImpacts = false) {
    const { view, controls, player, weapon } = this;
    const { facing } = view.combat;
    controls.reset();
    view.combat = this.makeController();
    view.combat.facing = facing;
    if (keepImpacts) view.feedback.cancelSwing();
    else {
      view.hitStop.reset();
      view.feedback.reset();
    }
    view.render(player, weapon, controls.sample());
    player.body.stop();
    this.hud.setDodge(1);
  }
}
