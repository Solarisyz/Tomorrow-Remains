import { drawZones } from "./ZoneEffects";
import { spinRadius } from "../skills/SkillController";
import { CrescentEffect } from "./CrescentEffect";
import type Phaser from "phaser";
import { skills } from "../config/build";
import type { Point } from "../core/contracts";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import type { WeaponMount } from "../weapons/WeaponMount";
import type { CombatController } from "./CombatController";

type Image = Phaser.GameObjects.Image;
type Edge = { center: Point; tip: Point; angle: number; age: number; rear: boolean };
const mix = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function capture(copy: Image, source: Image) {
  copy.setTexture(source.texture.key, source.frame.name)
    .setOrigin(source.originX, source.originY).setFlipX(source.flipX)
    .setScale(source.scaleX, source.scaleY).setRotation(source.rotation)
    .setPosition(source.x, source.y).setVisible(true);
}

export class SkillEffects {
  private readonly crescent = new CrescentEffect();
  private readonly rear: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly ghosts: { body: Image; sword: Image; age: number; armed: boolean }[] = [];
  private readonly edges: Edge[] = [];
  private previousBoost = 0;
  private age = Infinity;
  private lastDash?: Point;
  private next = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.rear = scene.add.graphics().setDepth(1.35);
    this.front = scene.add.graphics().setDepth(3.6);
  }

  clearTrails() {
    this.crescent.reset();
    this.edges.length = 0;
    this.lastDash = undefined;
    for (const ghost of this.ghosts) {
      ghost.age = Infinity;
      ghost.body.setVisible(false);
      ghost.sword.setVisible(false);
    }
    this.rear.clear();
    this.front.clear();
  }

  advance(dt: number, combat: CombatController) {
    const remaining = combat.run.stats.remaining("boost");
    if (!remaining || combat.state !== "idle") this.age = Infinity;
    else if (remaining > this.previousBoost) this.age = 0;
    else this.age += dt;
    this.previousBoost = remaining;
    return this.age;
  }

  render(dt: number, combat: CombatController, player: PlaceholderPlayer, sword: WeaponMount) {
    this.rear.clear();
    this.front.clear();
    drawZones(combat.skills, player.position, this.rear, this.front);
    this.crescent.render(dt, combat.skills, sword, this.rear, this.front);
    const cast = combat.skills.cast;
    const position = player.position;
    if (combat.charged && combat.attack) {
      // 引星的光点由护手沿剑刃移到剑尖，使用实际握点、旋转和遮挡层。
      const { x, y, depth } = sword.sprite;
      const pen = depth < 2 ? this.rear : this.front;
      const { activeStart, activeEnd } = combat.attack;
      const u = Math.min(1, combat.elapsed / activeStart);
      const alpha = 1 - Math.max(0, Math.min(1, (combat.elapsed - activeStart) / (activeEnd - activeStart)));
      const light = mix({ x, y }, sword.tip, u);
      pen.lineStyle(6, 0x3abaff, alpha * 0.47).lineBetween(x, y, light.x, light.y)
        .lineStyle(2, 0xb6ffff, alpha).lineBetween(x, y, light.x, light.y)
        .fillStyle(0xc7faff, alpha).fillCircle(light.x, light.y, 4);
      for (let i = 0; i < 4; i++) {
        const angle = u * 1.1 + i * Math.PI / 2;
        const dx = Math.cos(angle), dy = Math.sin(angle);
        pen.fillStyle(0xffffff, alpha).fillTriangle(light.x - 2 * dy, light.y + 2 * dx,
          light.x + 2 * dy, light.y - 2 * dx, light.x + dx * 13, light.y + dy * 13);
      }
    }
    for (const ghost of this.ghosts) {
      ghost.age += dt;
      const alpha = 0.58 * Math.max(0, 1 - ghost.age / 0.19) ** 2;
      ghost.body.setAlpha(ghost.armed ? alpha : alpha * 0.57).setVisible(alpha > 0);
      ghost.sword.setAlpha(alpha).setVisible(ghost.armed && alpha > 0);
    }
    const dash = cast?.id === "dash" && cast.time >= skills.dash.timing[0] && !combat.skills.recovery;
    const dodge = combat.dodgeDirection && combat.perfectProgress === undefined;
    if (dash || dodge || (combat.flashing && combat.attackPhase === "active")) {
      // 按实际位移留下全身快照，撞墙后不会继续生成。
      if (!this.lastDash || Math.hypot(position.x - this.lastDash.x, position.y - this.lastDash.y) >= (dodge ? 29 : 21)) {
        const image = (depth: number) => this.scene.add.image(0, 0, player.sprite.texture.key)
          .setDepth(depth).setTint(0x6aefff);
        const ghost = this.ghosts[this.next] ??= { body: image(1.2), sword: image(1.25), age: 0, armed: false };
        this.next = (this.next + 1) % 7;
        this.lastDash = { x: position.x, y: position.y };
        ghost.age = 0;
        capture(ghost.body, player.sprite);
        ghost.armed = !dodge;
        ghost.body.setAlpha(dodge ? 0.33 : 0.58).setTint(dodge ? 0x95b8ef : 0x65ffe1);
        ghost.sword.setVisible(ghost.armed);
        if (ghost.armed) {
          capture(ghost.sword, sword.sprite);
          ghost.sword.setAlpha(0.58).setDepth(sword.sprite.depth < 2 ? 1.15 : 1.25);
        }
      }
    } else this.lastDash = undefined;
    if (dash) {
      const tip = sword.tip;
      const g = sword.sprite.depth < 2 ? this.rear : this.front;
      const { x, y } = cast.aim;
      const endX = tip.x + x * 17, endY = tip.y + y * 17;
      for (const [width, color, alpha] of [[8, 0x31dcff, 0.25], [4, 0x58f5ff, 0.75], [1.8, 0xffffff, 1]]) {
        const midX = tip.x - x * 15, midY = tip.y - y * 15;
        g.fillStyle(color, alpha).fillPoints([
          { x: sword.sprite.x, y: sword.sprite.y },
          { x: midX + y * width, y: midY - x * width },
          { x: endX, y: endY },
          { x: midX - y * width, y: midY + x * width },
        ], true);
      }
    }

    for (const edge of this.edges) edge.age += dt;
    while (this.edges.length && this.edges[0].age > 0.145) this.edges.shift();
    if (cast?.id === "spin" && cast.time >= skills.spin.timing[0] && !combat.skills.recovery) {
      const { x, y, depth } = sword.sprite;
      // 以腰部为圆心，沿实际剑尖方向延展外刃，消除八向握点切换造成的半径跳变。
      const tip = sword.tip;
      const center = { x: position.x, y: position.y - 38 };
      const angle = Math.atan2(tip.y - center.y, (tip.x - center.x) * 0.82);
      const radius = spinRadius(cast) * 0.9;
      const outer = { x: center.x + radius * Math.cos(angle), y: center.y + radius * 0.82 * Math.sin(angle) };
      const g = depth < 2 ? this.rear : this.front;
      g.fillStyle(0xab86ff, 0.62).fillTriangle(x, y, tip.x, tip.y, outer.x, outer.y)
        .lineStyle(2, 0xffffff).lineBetween(tip.x, tip.y, outer.x, outer.y)
        .fillStyle(0xd7fbff).fillCircle(tip.x, tip.y, 3);
      const last = this.edges.at(-1);
      if (last) {
        const delta = angle - last.angle;
        const arc = Math.atan2(Math.sin(delta), Math.cos(delta));
        const steps = Math.ceil(Math.abs(arc) / 0.095);
        for (let k = 1; k < steps; k++) {
          const t = k / steps;
          const pivot = mix(last.center, center, t);
          const a = last.angle + t * arc;
          const edge = { x: pivot.x + radius * Math.cos(a), y: pivot.y + radius * 0.82 * Math.sin(a) };
          this.edges.push({ center: pivot, tip: edge, angle: a, age: last.age * (1 - t), rear: Math.sin(a) < 0 });
        }
      }
      this.edges.push({ center, tip: outer, angle, age: 0, rear: depth < 2 });
    }
    for (let i = 1; i < this.edges.length; i++) {
      const a = this.edges[i - 1], b = this.edges[i];
      const g = b.rear ? this.rear : this.front;
      const strength = (1 - a.age / 0.145) ** 1.4;
      const u = mix(a.center, a.tip, 1 - strength * 0.55);
      const v = mix(b.center, b.tip, 1 - (1 - b.age / 0.145) ** 1.4 * 0.55);
      g.fillStyle(0x9161ff, strength * 0.6)
        .fillTriangle(u.x, u.y, a.tip.x, a.tip.y, b.tip.x, b.tip.y)
        .fillTriangle(u.x, u.y, v.x, v.y, b.tip.x, b.tip.y);
      for (const [offset, width, color] of [[1.09, 1.5, 0xd0abff], [1, 16, 0x9060ff], [1, 5, 0x80dfff], [1, 2, 0xffffff], [0.73, 1, 0xffebff]]) {
        const p = mix(a.center, a.tip, offset), q = mix(b.center, b.tip, offset);
        g.lineStyle(width * strength, color, strength * (width > 5 ? 0.35 : 1)).lineBetween(p.x, p.y, q.x, q.y);
      }
    }
    if (this.previousBoost) this.embers(position);
  }

  private embers(origin: Point) {
    const time = -this.previousBoost;
    const fade = Math.min(1, -time * 4);
    if (this.age < 0.38) {
      const t = this.age / 0.38;
      this.front.lineStyle(4 * (1 - t), 0xff394a, 1 - t)
        .strokeEllipse(origin.x, origin.y, 135 * Math.sqrt(t), 49 * Math.sqrt(t));
    }
    for (let i = 0; i < 24; i++) {
      const phase = time * (0.68 + i % 4 * 0.1) + i * 0.618;
      const life = phase - Math.floor(phase);
      const angle = time * (3.6 + i % 3 * 0.52) + i * 2.4;
      const radius = 28 + 9 * Math.sin(i * 13 + time * 2) + 8 * life;
      const x = origin.x + Math.cos(angle) * radius;
      const y = origin.y + Math.sin(angle) * radius * 0.38 - life * 83;
      const g = Math.sin(angle) < 0 ? this.rear : this.front;
      const alpha = Math.sin(life * Math.PI) * fade;
      const r = 1.6 + i % 3 * 0.56;
      g.fillStyle(0xff0024, 0.24 * alpha).fillCircle(x, y, 2.2 * r)
        .fillStyle(0xff132e, alpha).fillCircle(x, y, r)
        .fillStyle(0xffdfbc, alpha).fillCircle(x, y, r * 0.45)
        .lineStyle(1.4, 0xff192d, 0.84 * alpha).lineBetween(x, y, x + 5 * Math.sin(angle), y + 5);
    }
  }
}
