import { behindPlayer } from "../player/Facing";
import type Phaser from "phaser";
import { waveHeight } from "../player/SkillPose";
import { skills } from "../config/build";
import type { Point } from "../core/contracts";
import { crescentEdge, crescentScale } from "../skills/CrescentShape";
import type { SkillController } from "../skills/SkillController";
import type { WeaponMount } from "../weapons/WeaponMount";

type Ink = Phaser.GameObjects.Graphics;
type Bolt = SkillController["bolts"][number];
type Sample = { tip: Point; age: number; rear: boolean };

export class CrescentEffect {
  private readonly launches = new WeakMap<Bolt, Point>();
  private readonly trail: Sample[] = [];

  reset() {
    this.trail.length = 0;
  }

  render(dt: number, controller: SkillController, sword: WeaponMount, rear: Ink, front: Ink) {
    const cast = controller.cast;
    for (const sample of this.trail) sample.age += dt;
    while (this.trail.length && this.trail[0].age >= 0.105) this.trail.shift();
    const [wind, active, tail] = skills.wave.timing;
    if (cast?.id === "wave" && cast.time >= wind * 0.45 && cast.time < wind + active + tail * 0.24) {
      this.trail.push({ tip: sword.tip, age: 0, rear: sword.sprite.depth < 2 });
    }
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i];
      const k = 1 - a.age / 0.105;
      const g = b.rear ? rear : front;
      g.lineStyle(8 * k, 0x168aff, 0.36 * k).lineBetween(a.tip.x, a.tip.y, b.tip.x, b.tip.y)
        .lineStyle(2 * k, 0x90ffff, k).lineBetween(a.tip.x, a.tip.y, b.tip.x, b.tip.y);
    }
    for (const bolt of controller.bolts) {
      // 只在出刃帧采样剑尖。后续转身、闪避或挥剑都不会牵动飞行中的月牙。
      let tip = this.launches.get(bolt);
      if (!tip) {
        const dir = bolt.cast.aim;
        tip = bolt.cast === cast ? sword.tip : {
          x: bolt.origin.x + dir.x * bolt.launch,
          y: bolt.origin.y + dir.y * bolt.launch - waveHeight,
        };
        this.launches.set(bolt, tip);
      }
      const aim = bolt.cast.aim;
      const travel = bolt.distance - bolt.launch;
      const fade = Math.min(1, (skills.wave.reach[bolt.cast.level] - bolt.distance) / 36);
      const g = behindPlayer(aim) && travel < 20 ? rear : front;
      this.draw(g, tip, aim, travel, fade);
    }
  }

  private draw(g: Ink, tip: Point, aim: Point, travel: number, fade: number) {
    const shape = skills.wave.crescent;
    const scale = crescentScale(travel);
    const half = shape.half * scale;
    const at = (forward: number, side: number) => ({
      x: tip.x + aim.x * (travel + forward) - aim.y * side,
      y: tip.y + aim.y * (travel + forward) + aim.x * side,
    });
    // 两条抛物线共享尖端，外弧顶点沿剑尖射线前进。
    for (const [offset, width, color, alpha] of [
      [-15, 8, 0x3276ff, 0.22], [-8, 7, 0x09ceff, 0.38],
      [4, 21, 0x127bff, 0.33], [0, shape.thickness, 0x24e7ff, 0.92], [0, 6, 0xf0ffff, 1],
    ]) {
      const points: Point[] = [];
      for (let i = -16; i <= 16; i++) {
        const t = i / 16;
        points.push(at(offset * scale + crescentEdge(t, scale), half * t));
      }
      for (let i = 15; i > -16; i--) {
        const t = i / 16;
        points.push(at(offset * scale + crescentEdge(t, scale, width), half * t));
      }
      g.fillStyle(color, alpha * fade).fillPoints(points, true);
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const p = (travel / 72 + i * 0.381) % 1;
        const side = sign * (0.32 + 0.16 * i + p * 0.3) * half;
        const start = at((-18 - p * 49) * shape.scale, side), end = at((-15 - p * 38) * shape.scale, side);
        g.lineStyle((i % 2 + 1) * shape.scale, 0x9cffff, (1 - p) * fade)
          .lineBetween(start.x, start.y, end.x, end.y);
      }
    }
    if (travel < shape.expand) {
      const k = 1 - travel / shape.expand;
      g.fillStyle(0x2cdaff, k * 0.45).fillCircle(tip.x, tip.y, 12 * k * shape.scale)
        .fillStyle(0xffffff, k).fillCircle(tip.x, tip.y, 5 * k * shape.scale);
    }
  }
}
