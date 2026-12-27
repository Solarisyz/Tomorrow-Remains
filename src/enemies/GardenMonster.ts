import Phaser from "phaser";
import type { CombatTarget } from "../combat/CombatTypes";
import {
  gardenIdle, gardenLunges, gardenMonsterAction, gardenMonsterBodySize, gardenMonsters, gardenMonsterTactics, gardenSpores, prismGuard,
  type GardenMonsterKind,
} from "../config/skyGarden";
import { gardenMonsterArt, gardenMonsterTextureScale } from "../core/assets";
import type { DamageRequest, DamageResult, Point } from "../core/contracts";
import { Health } from "../core/Health";
import { normalize } from "../core/inputState";
import { attackContact, attackPathPoint, type GardenAttackPath } from "../levels/gardenAttackPath";
import type { GardenBattlefield } from "../levels/GardenBattlefield";
import { ShardfangMotion } from "./ShardfangMotion";
import { beastAnchor, beastPixels, beastScale, paintShardfang } from "./ShardfangArt";
import { EnemyRecoil } from "./EnemyRecoil";
import { gardenAttackFacing, gardenFacingVector, gardenMovementFacing, type GardenFacing } from "./gardenFacing";
import { GardenIdleMotion } from "./GardenIdleMotion";
import { gardenCrowd, gardenRetreat, gardenSteer, moveAlong, turnDirection } from "./gardenMonsterSteering";
import type { GardenHit, GardenSporeVolleys } from "./GardenSporeVolleys";
import { prismShieldCovers, prismSlamContact } from "./prismShield";

type LungeAttack = { type: "lunge"; path: GardenAttackPath; speed: number; radius: number };
type SlamAttack = { type: "slam"; path: GardenAttackPath };
type LockedAttack = LungeAttack | SlamAttack | { type: "spores"; paths: readonly GardenAttackPath[] };

type Action =
  | { phase: "idle" }
  | { phase: "hunt"; readyAt: number }
  | { phase: "windup"; started: number; attack: LockedAttack }
  | { phase: "lunge"; started: number; attack: LungeAttack; distance: number; connected: boolean }
  | { phase: "release"; started: number; slam?: SlamAttack }
  | { phase: "recover"; started: number }
  | { phase: "dead" };

export class GardenMonster implements CombatTarget {
  readonly meleeRadius = gardenMonsterBodySize / 2;
  readonly collider: Phaser.GameObjects.Zone;
  private readonly recoil: EnemyRecoil;
  private readonly body: Phaser.Physics.Arcade.Body;
  private readonly hp: Health;
  private readonly spec: typeof gardenMonsters[GardenMonsterKind];
  private readonly art: typeof gardenMonsterArt[GardenMonsterKind];
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly beast?: { motion: ShardfangMotion; texture: Phaser.Textures.CanvasTexture };
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly idle: GardenIdleMotion;
  private action: Action = { phase: "idle" };
  private facing: GardenFacing = "down";
  private lastPosition: Point;
  private lastUpdateAt: number;
  private attackDirection: Point = gardenFacingVector.down;
  private hurtAt = -Infinity;
  private lastWindupAt: number;
  private retreatStarted?: number;
  private guardTurnAt = -Infinity;
  private shieldHitAt = -Infinity;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly id: string,
    private readonly kind: GardenMonsterKind,
    at: Point,
    private readonly phase: number,
    private readonly clock: () => number,
    readonly group: number,
    private readonly onHit: () => void,
    private readonly attackerPosition?: () => Point,
  ) {
    this.spec = gardenMonsters[kind];
    this.art = gardenMonsterArt[kind];
    this.hp = new Health(this.spec.hp);
    this.collider = scene.add.zone(at.x, at.y, gardenMonsterBodySize, gardenMonsterBodySize);
    scene.physics.add.existing(this.collider);
    this.body = this.collider.body as Phaser.Physics.Arcade.Body;
    this.body.setCollideWorldBounds(true);
    this.recoil = new EnemyRecoil(this.body);
    this.collider.once(Phaser.GameObjects.Events.DESTROY, () => this.recoil.stop());
    this.lastPosition = at;
    this.shadow = scene.add.ellipse(at.x, at.y, this.art.shadowWidth, 16, 0x285472, 0.29);
    this.sprite = scene.add.image(at.x, at.y, this.art.key, "front").setDepth(1);
    this.marks = scene.add.graphics().setDepth(-2);
    this.bar = scene.add.graphics().setDepth(5);
    const time = clock();
    if (kind === "s") {
      const key = "shardfang-" + Phaser.Utils.String.UUID();
      const texture = scene.textures.createCanvas(key, beastPixels, beastPixels);
      if (!texture) throw new Error("无法创建晶爪兽动作贴图");
      this.beast = { motion: new ShardfangMotion(at, time, phase), texture };
      this.sprite.setTexture(key).setOrigin(0.5, beastAnchor).setScale(beastScale);
      this.sprite.once(Phaser.GameObjects.Events.DESTROY, () => scene.textures.remove(key));
    }
    this.idle = new GardenIdleMotion(kind, at, time);
    this.lastUpdateAt = time;
    this.lastWindupAt = time;
    this.draw(time);
  }

  get health() { return this.hp.state; }
  get position(): Point { return this.body.center; }
  get defeated(): boolean { return this.action.phase === "dead"; }
  get lastWindup(): number { return this.lastWindupAt; }
  private get shieldRaised(): boolean {
    return this.kind === "p" && !this.recoil.stunned
      && (this.action.phase === "hunt" || this.action.phase === "windup");
  }

  private shieldCovers(source: Point): boolean {
    return this.shieldRaised && prismShieldCovers(this.position, gardenFacingVector[this.facing], source);
  }

  takeDamage(request: DamageRequest): DamageResult {
    const guarded = !!this.attackerPosition && this.shieldCovers(this.attackerPosition());
    if (guarded) {
      request = { ...request, amount: Math.round(request.amount * prismGuard.shieldDamageRatio) };
      this.shieldHitAt = this.clock();
    }
    const result = this.hp.takeDamage(request);
    if (result.applied > 0) {
      this.hurtAt = this.clock();
      this.onHit();
      if (result.defeated) this.die();
    }
    return guarded ? { ...result, guarded: true } : result;
  }

  pull(center: Point) {
    if (this.defeated) return;
    // 冲刺以绝对路径移动，先结束冲刺，避免下一帧回跳。
    if (this.action.phase === "lunge") this.recover(this.clock());
    this.recoil.pull(center);
  }

  knockback(origin: Point, distance: number, stun = 0): void {
    if (this.defeated || this.shieldCovers(this.attackerPosition?.() ?? origin)) return;
    this.recoil.start(origin, distance, stun, gardenFacingVector[this.facing]);
    if (stun > 0) {
      this.action = { phase: "hunt", readyAt: this.clock() };
      this.retreatStarted = undefined;
      this.marks.clear();
    }
  }

  update(
    time: number, alert: boolean, player: Point, map: GardenBattlefield, neighbors: readonly GardenMonster[],
    requestWindup: (kind: GardenMonsterKind, group: number) => boolean, spores: GardenSporeVolleys,
    hit: GardenHit,
  ): void {
    if (this.action.phase === "dead") return;
    if (this.recoil.stunned) {
      this.updateVisuals(time);
      return;
    }
    this.recoil.beforeAI();
    if (this.action.phase === "idle" && alert) this.action = { phase: "hunt", readyAt: time + 170 + this.phase * 55 };
    else if (this.action.phase === "hunt" && !alert) this.setIdle(time);
    const action = this.action;
    const here = this.position;
    if (action.phase === "windup") this.followWindup(action.attack, map);
    if (action.phase === "idle" || (action.phase === "hunt" && this.kind !== "p")) {
      this.setFacing(gardenMovementFacing({
        x: here.x - this.lastPosition.x,
        y: here.y - this.lastPosition.y,
      }, this.facing));
    }
    this.marks.clear();
    switch (action.phase) {
      case "idle":
        this.idleMove(time, map, neighbors);
        break;
      case "hunt":
        this.hunt(time, action.readyAt, player, map, neighbors, requestWindup);
        break;
      case "windup":
        if (time - action.started >= this.spec.windupMs) this.release(time, action.attack, player, map, spores, hit);
        break;
      case "lunge":
        this.sweepLunge(time, action, player, map, hit);
        break;
      case "release": {
        const duration = action.slam ? prismGuard.releaseMs : gardenSpores.releaseMs;
        if (time - action.started >= duration) this.recover(action.started + duration);
        break;
      }
      case "recover":
        if (time - action.started >= this.spec.recoveryMs) {
          if (alert) this.action = { phase: "hunt", readyAt: time };
          else this.setIdle(time);
        }
        break;
    }
    this.recoil.afterAI();
    this.updateVisuals(time);
  }

  private updateVisuals(time: number): void {
    this.lastPosition = { ...this.position };
    this.lastUpdateAt = time;
    this.draw(time);
  }

  private setIdle(time: number): void {
    this.action = { phase: "idle" };
    this.retreatStarted = undefined;
    this.idle.resume(time);
  }

  private idleMove(time: number, map: GardenBattlefield, neighbors: readonly GardenMonster[]): void {
    const here = this.position;
    const movement = this.idle.update(time, here, map.navigation, target => !neighbors.some(peer =>
      peer !== this && Math.hypot(peer.position.x - target.x, peer.position.y - target.y) < gardenMonsterBodySize));
    const desired = movement
      ? gardenSteer(map.navigation, here, movement.target, { x: 0, y: 0 }, movement.speed)
      : { x: 0, y: 0 };
    const current = this.body.velocity;
    const dx = desired.x - current.x;
    const dy = desired.y - current.y;
    const seconds = (time - this.lastUpdateAt) / 1000;
    const change = Math.hypot(dx, dy);
    const blend = change > 0 ? Math.min(1, gardenIdle.acceleration * seconds / change) : 1;
    const next = { x: current.x + dx * blend, y: current.y + dy * blend };
    const clear = map.navigation.canTravel(here, moveAlong(here, next, seconds));
    const velocity = clear ? next : desired;
    this.body.setVelocity(velocity.x, velocity.y);
  }

  private hunt(
    time: number, readyAt: number, player: Point, map: GardenBattlefield,
    neighbors: readonly GardenMonster[], requestWindup: (kind: GardenMonsterKind, group: number) => boolean,
  ): void {
    const here = this.position;
    const dx = player.x - here.x;
    const dy = player.y - here.y;
    const distance = Math.hypot(dx, dy);
    const direction = normalize(dx, dy, gardenFacingVector[this.facing]);
    if (this.kind === "p" && time >= this.guardTurnAt) {
      this.setFacing(gardenAttackFacing(direction));
      this.guardTurnAt = time + prismGuard.turnMs;
    }
    const inRange = distance <= this.spec.range && map.lineClear(here, player);
    let destination: Point | undefined;
    let lunge: LungeAttack | undefined;
    let canAttack = false;
    if (!inRange) {
      this.retreatStarted = undefined;
      destination = map.navigation.chase(here, player);
    } else if (this.kind === "b") {
      destination = this.sporePosition(time, player, direction, distance, map);
      canAttack = !destination;
    } else if (this.kind === "p") {
      canAttack = true;
    } else if (this.kind === "s") {
      const attack = this.lunge("s", here, direction, map);
      const canReach = this.canCharge(attack, distance);
      if (canReach && !this.crowdedLane(attack.path, distance, neighbors)) {
        lunge = attack;
      } else {
        destination = this.findChargePosition(player, direction, distance, map, neighbors);
        if (!destination && canReach) lunge = attack;
        if (!destination && !lunge) destination = map.navigation.chase(here, player);
      }
      canAttack = !!lunge;
    } else {
      const { standOff, backOffBelow } = gardenMonsterTactics.d;
      lunge = this.lunge("d", here, direction, map);
      canAttack = lunge.path.length + lunge.radius >= distance;
      if (distance < backOffBelow) destination = gardenRetreat(map.navigation, here, direction, player, distance, standOff);
      else if (!canAttack || distance > standOff + 4) destination = map.navigation.chase(here, player);
    }
    const { push, crowded } = gardenCrowd(this, neighbors);
    const velocity = gardenSteer(map.navigation, here, destination, push, this.spec.speed);
    const hasRoom = !crowded || (velocity.x === 0 && velocity.y === 0);
    if (canAttack && hasRoom && time >= readyAt && requestWindup(this.kind, this.group)) {
      this.body.stop();
      this.windUp(time, direction, map, lunge);
      return;
    }
    this.body.setVelocity(velocity.x, velocity.y);
  }

  private sporePosition(time: number, player: Point, direction: Point, distance: number, map: GardenBattlefield) {
    const { backOffBelow, standOff, approachAbove, backOffMs } = gardenMonsterTactics.b;
    const here = this.position;
    if (distance >= standOff) this.retreatStarted = undefined;
    if (distance < backOffBelow) this.retreatStarted ??= time;
    if (this.retreatStarted !== undefined && time - this.retreatStarted < backOffMs) {
      const retreat = gardenRetreat(map.navigation, here, direction, player, distance, standOff);
      if (retreat) return retreat;
    }
    if (distance > approachAbove) return map.navigation.chase(here, player);
  }

  private lunge(kind: "d" | "s", from: Point, direction: Point, map: GardenBattlefield): LungeAttack {
    const { reach, speed, hitRadius } = gardenLunges[kind];
    const path = map.attackPath({ ...from }, direction, reach, gardenMonsterBodySize / 2);
    return { type: "lunge", path, speed, radius: hitRadius };
  }

  private canCharge(attack: LungeAttack, distance: number): boolean {
    return attack.path.length >= Math.max(distance - attack.radius, Math.min(distance, gardenMonsterTactics.s.minCharge));
  }

  private crowdedLane(path: GardenAttackPath, distance: number, neighbors: readonly GardenMonster[]): boolean {
    const limit = Math.min(distance, path.length);
    return neighbors.some(other => {
      if (other === this) return false;
      const along = (other.position.x - path.origin.x) * path.direction.x + (other.position.y - path.origin.y) * path.direction.y;
      return along > 0 && along < limit && !!attackContact(path, 0, limit, other.position, gardenMonsterTactics.s.laneRadius);
    });
  }

  private findChargePosition(
    player: Point, toward: Point, distance: number, map: GardenBattlefield, neighbors: readonly GardenMonster[],
  ): Point | undefined {
    const { lineOffset, minCharge } = gardenMonsterTactics.s;
    const radius = Math.max(minCharge, Math.min(distance, this.spec.range - 12));
    const turn = Math.atan2(lineOffset, radius);
    const wideTurn = Math.atan2(lineOffset * 2, radius);
    const away = { x: -toward.x, y: -toward.y };
    const side = this.phase % 2 ? -1 : 1;
    for (const angle of [turn * side, -turn * side, wideTurn * side, -wideTurn * side]) {
      const radial = turnDirection(away, angle);
      const next = moveAlong(player, radial, radius);
      if (!map.navigation.canTravel(this.position, next) || !map.lineClear(next, player)) continue;
      const attack = this.lunge("s", next, { x: -radial.x, y: -radial.y }, map);
      if (this.canCharge(attack, radius) && !this.crowdedLane(attack.path, radius, neighbors)) return next;
    }
  }

  private windUp(time: number, direction: Point, map: GardenBattlefield, lunge?: LungeAttack): void {
    const origin = { ...this.position };
    this.lastWindupAt = time;
    this.retreatStarted = undefined;
    this.attackDirection = direction;
    this.setFacing(gardenAttackFacing(direction));
    let attack: LockedAttack;
    if (lunge) attack = lunge;
    else if (this.kind === "p") {
      const path = map.attackPath(origin, direction, prismGuard.reach, 0);
      attack = { type: "slam", path };
    } else {
      const { count, spacingDegrees, reach, radius } = gardenSpores;
      const center = Math.atan2(direction.y, direction.x);
      const paths = Array.from({ length: count }, (_, index) => {
        const angle = center + Phaser.Math.DegToRad((index - (count - 1) / 2) * spacingDegrees);
        return map.attackPath(origin, { x: Math.cos(angle), y: Math.sin(angle) }, reach, radius);
      });
      attack = { type: "spores", paths };
    }
    this.action = { phase: "windup", started: time, attack };
  }

  private followWindup(attack: LockedAttack, map: GardenBattlefield): void {
    const here = { ...this.position };
    if (Math.hypot(here.x - this.lastPosition.x, here.y - this.lastPosition.y) < 0.001) return;
    // 击退可以移动蓄力中的异种，保留锁定方向并从新位置重新截停预警路径。
    const rebase = (path: GardenAttackPath, clearance: number) =>
      map.attackPath(here, path.direction, path.length, clearance);
    if (attack.type === "spores") {
      attack.paths = attack.paths.map(path => rebase(path, gardenSpores.radius));
    } else {
      attack.path = rebase(attack.path, attack.type === "lunge" ? gardenMonsterBodySize / 2 : 0);
    }
  }

  private setFacing(facing: GardenFacing): void {
    if (facing === this.facing) return;
    this.facing = facing;
    if (this.beast) return;
    if (facing === "down" || facing === "up") {
      this.sprite.setFrame(facing === "down" ? "front" : "back").setFlipX(false);
    } else {
      this.sprite.setFrame("side").setFlipX(facing !== this.art.sideFacing);
    }
  }

  private release(
    time: number, attack: LockedAttack, player: Point, map: GardenBattlefield, spores: GardenSporeVolleys,
    hit: GardenHit,
  ): void {
    if (attack.type === "spores") {
      this.action = { phase: "release", started: time };
      spores.fire(attack.paths, time, this.id);
      return;
    }
    if (attack.type === "slam") {
      this.action = { phase: "release", started: time, slam: attack };
      const contact = prismSlamContact(attack.path, player);
      if (contact && map.lineClear(contact, player)) hit(this.spec.damage, this.id, this.position);
      return;
    }
    const action = { phase: "lunge" as const, started: time, attack, distance: 0, connected: false };
    this.action = action;
    this.sweepLunge(time, action, player, map, hit);
  }

  private sweepLunge(
    time: number, action: Extract<Action, { phase: "lunge" }>, player: Point, map: GardenBattlefield,
    hit: GardenHit,
  ): void {
    const { speed, radius } = action.attack;
    const lastPoint = attackPathPoint(action.attack.path, action.distance);
    const here = { ...this.position };
    if (Math.hypot(here.x - lastPoint.x, here.y - lastPoint.y) >= 0.001) {
      const { path } = action.attack;
      // 首段击退仍允许冲刺继续。从被推到的位置扫过剩余行程，避免回跳或隔墙命中。
      action.attack.path = map.attackPath(here, path.direction, path.length - action.distance, gardenMonsterBodySize / 2);
      action.started += action.distance / speed * 1000;
      action.distance = 0;
    }
    const { path } = action.attack;
    const distance = Math.min(path.length, (time - action.started) * speed / 1000);
    const position = attackPathPoint(path, distance);
    // 位移和判定使用预警时截停的中心路径，包括低帧率跨过终点的最后一段。
    this.body.reset(position.x, position.y);
    if (!action.connected) {
      const contact = attackContact(path, action.distance, distance, player, radius);
      if (contact && map.lineClear(contact, player)) {
        action.connected = true;
        hit(this.spec.damage, this.id, contact);
      }
    }
    action.distance = distance;
    const tail = attackPathPoint(path, Math.max(0, distance - 42));
    this.marks.lineStyle(radius * 1.2, this.spec.color, 0.46).lineBetween(tail.x, tail.y, position.x, position.y);
    this.marks.fillStyle(this.spec.color, 0.40).fillCircle(position.x, position.y, radius * 0.65);
    if (distance >= path.length) this.recover(time);
  }

  private recover(time: number): void {
    this.body.stop();
    this.action = { phase: "recover", started: time };
  }

  private drawWarning(attack: LockedAttack, progress: number): void {
    const g = this.marks;
    const color = this.spec.color;
    if (attack.type === "spores") {
      for (const path of attack.paths) {
        if (path.length === 0) continue;
        const end = attackPathPoint(path, path.length);
        const front = attackPathPoint(path, path.length * progress);
        g.lineStyle(2, color, 0.45).lineBetween(path.origin.x, path.origin.y, end.x, end.y);
        g.lineStyle(4, color, 0.82).lineBetween(path.origin.x, path.origin.y, front.x, front.y);
        g.fillStyle(color, 0.92).fillCircle(front.x, front.y, 4);
      }
      return;
    }
    if (attack.type === "slam") {
      const { path } = attack;
      const side = { x: -path.direction.y, y: path.direction.x };
      const end = attackPathPoint(path, path.length);
      const front = attackPathPoint(path, path.length * progress);
      const left = (point: Point) => moveAlong(point, side, prismGuard.halfWidth);
      const right = (point: Point) => moveAlong(point, side, -prismGuard.halfWidth);
      const polygon = [left(path.origin), left(end), right(end), right(path.origin)];
      g.fillStyle(color, 0.25).fillPoints(polygon, true);
      g.lineStyle(2, color, 0.9).strokePoints(polygon, true);
      const a = left(front);
      const b = right(front);
      g.lineStyle(5, 0xffbd52, 0.95).lineBetween(a.x, a.y, b.x, b.y);
      return;
    }
    const { path, radius } = attack;
    const end = attackPathPoint(path, path.length);
    const front = attackPathPoint(path, path.length * progress);
    const { x, y } = path.origin;
    g.lineStyle(2 * radius, color, 0.28).lineBetween(x, y, end.x, end.y);
    g.fillStyle(color, 0.28).fillCircle(x, y, radius).fillCircle(end.x, end.y, radius);
    g.lineStyle(2, color, 0.85).strokeCircle(end.x, end.y, radius);
    g.lineStyle(6, color, 0.98).lineBetween(x, y, front.x, front.y);
    g.fillStyle(color, 0.92).fillCircle(front.x, front.y, 5);
  }

  private draw(time: number): void {
    const { x, y } = this.position;
    const action = this.action;
    const { color, windupMs } = this.spec;
    if (this.beast) {
      const { texture, motion } = this.beast;
      if (action.phase === "dead" || action.phase === "release") return;
      const stage = this.recoil.stunned ? "stun" : action.phase;
      const elapsed = "started" in action ? time - action.started : 0;
      const duration = action.phase === "lunge" ? action.attack.path.length * 1000 / action.attack.speed : 1;
      const pose = motion.sample(time, this.position, stage,
        elapsed, this.attackDirection, duration);
      if (action.phase === "windup") this.drawWarning(action.attack, Math.min(1, elapsed / windupMs));
      paintShardfang(texture.context, pose);
      texture.refresh();
      this.sprite.setPosition(x, y + 3);
      const hurt = 1 - (time - this.hurtAt) / gardenMonsterAction.hurtMs;
      if (hurt > 0) this.sprite.setTintFill(hurt > 0.5 ? 0xfffbec : 0xffdabb);
      else this.sprite.clearTint();
      this.shadow.setPosition(x, y + 5).setScale(1 + pose.landing * 0.3 - pose.air * 0.22, 1 - pose.air * 0.35);
      this.drawHealth(1 + pose.air * 6);
      return;
    }
    const floating = 9 + Math.sin(time / 185 + this.phase) * 3;
    let lift = floating;
    let offset = 0;
    let stretchX = 1;
    let stretchY = 1;
    if (this.shieldRaised) {
      const face = gardenFacingVector[this.facing];
      const angle = Math.atan2(face.y, face.x);
      const span = Phaser.Math.DegToRad(prismGuard.shieldHalfAngle);
      const blocked = time - this.shieldHitAt < gardenMonsterAction.hurtMs;
      this.marks.lineStyle(blocked ? 5 : 3, blocked ? 0xffedbe : 0xcb791f, 0.95)
        .beginPath().arc(x, y, 35, angle - span, angle + span).strokePath();
    }
    if (action.phase === "windup") {
      const progress = Phaser.Math.Clamp((time - action.started) / windupMs, 0, 1);
      this.drawWarning(action.attack, progress);
      lift *= 1 - progress * 0.55;
      offset = -progress * 6;
      stretchX += progress * (this.kind === "b" ? -0.24 : 0.14);
      stretchY -= progress * (this.kind === "d" ? 0.36 : 0.23);
      this.marks.fillStyle(color, 0.28 + progress * 0.35).fillCircle(x, y, 9 + progress * 7);
      this.sprite.setTint(this.kind === "b" ? 0xffd4ff : 0xffe0b6);
    } else if (action.phase === "lunge" || action.phase === "release") {
      if (action.phase === "release" && action.slam) this.drawWarning(action.slam, 1);
      lift += this.kind === "d" ? 7 : 2;
      stretchX = this.kind === "b" ? 1.25 : 1.10;
      stretchY = 1.13;
      this.sprite.setTint(this.kind === "b" ? 0xfbd5ff : 0xffe8bc);
    } else {
      this.sprite.clearTint();
      if (action.phase === "recover") {
        const recoil = Math.max(0, 1 - (time - action.started) / 175);
        offset = -recoil * (this.kind === "d" ? 9 : 4);
        stretchY -= recoil * 0.21;
      }
    }
    const hurt = Math.max(0, 1 - (time - this.hurtAt) / gardenMonsterAction.hurtMs);
    if (hurt > 0) {
      this.sprite.setTintFill(hurt > 0.5 ? 0xfffbec : 0xffdabb);
      stretchX += hurt * 0.13;
      stretchY -= hurt * 0.10;
    }
    this.shadow.setPosition(x, y + 6).setScale(1 + (stretchX - 1) * 0.6, 1);
    const scale = this.art.scale / gardenMonsterTextureScale;
    this.sprite.setPosition(x + offset * this.attackDirection.x, y + 5 - lift + offset * this.attackDirection.y)
      .setScale(scale * stretchX, scale * stretchY);
    this.drawHealth(lift);
  }

  private drawHealth(lift: number) {
    const { x, y } = this.position;
    const { current, max } = this.health;
    const yBar = y - lift - this.art.barOffset;
    this.bar.clear().fillStyle(0x153852, 0.9).fillRoundedRect(x - 20, yBar, 40, 6, 3);
    this.bar.fillStyle(current === max ? 0x92e1e8 : 0xffae73).fillRect(x - 18, yBar + 2, 36 * current / max, 2);
  }

  private die(): void {
    this.action = { phase: "dead" };
    this.body.stop();
    this.body.enable = false;
    this.collider.destroy();
    this.bar.destroy();
    this.marks.destroy();
    this.sprite.setTintFill(this.kind === "b" ? 0xffc9f9 : 0xffe1a8);
    const duration = gardenMonsterAction.deathMs;
    this.scene.tweens.add({
      targets: this.sprite, alpha: 0, y: this.sprite.y + (this.kind === "s" ? 8 : -15),
      scaleX: this.sprite.scaleX * 0.62, scaleY: this.sprite.scaleY * 0.50, duration,
      ease: "Quad.easeIn",
      onComplete: () => this.sprite.destroy(),
    });
    this.scene.tweens.add({
      targets: this.shadow, alpha: 0, duration,
      onComplete: () => this.shadow.destroy(),
    });
  }
}
