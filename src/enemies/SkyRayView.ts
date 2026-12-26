import type Phaser from "phaser";
import { paintPillar, pillarFrame } from "../assets/sky-ray/PillarArt";
import { featherFrame, featherStyles, paintFeather, paintRay } from "../assets/sky-ray/RayArt";
import { roof, skyRay } from "../config/skyRay";
import type { Point } from "../core/contracts";
import { along, distance, floorPoint, rotation, safeInWave, spacing, trackEnd } from "../levels/Rooftop";
import type { SkyRay } from "./SkyRay";

const { center, inner } = roof;
const { tide, wing, rush } = skyRay;
const turn = 2 * Math.PI;
const warm = 0xe53458, ice = 0x75ffff, ivory = 0xfffcdf, gold = 0xffcb55;
const ring = (r: number, angle = 0, arc = turn, n = 96) =>
  Array.from({ length: n + 1 }, (_, i) => floorPoint(r, angle + arc * i / n));

function surface(scene: Phaser.Scene, key: string, w: number, h: number) {
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) throw Error("无法创建天台战贴图 " + key);
  scene.events.once("shutdown", () => scene.textures.remove(key));
  return texture;
}

export class SkyRayView {
  private readonly skin: Phaser.Textures.CanvasTexture;
  private readonly body: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly light: Phaser.Textures.CanvasTexture;
  private readonly beam: Phaser.GameObjects.Image;
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly sparks: Phaser.GameObjects.Graphics;
  private readonly shards: Phaser.GameObjects.Image[] = [];
  private flashUntil = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly ray: SkyRay) {
    this.skin = surface(scene, "sky-ray", 512, 512);
    this.light = surface(scene, "sun-pillar", pillarFrame.width, pillarFrame.height);
    for (const style of featherStyles) {
      const texture = surface(scene, style.key, featherFrame.width, featherFrame.height);
      paintFeather(texture.context, style);
      texture.refresh();
    }
    this.floor = scene.add.graphics().setDepth(-3);
    this.shadow = scene.add.image(0, 0, this.skin.key).setTintFill(0x173970).setDepth(-2).setAlpha(0.29);
    this.body = scene.add.image(0, 0, this.skin.key).setDepth(1);
    this.beam = scene.add.image(center.x, 0, this.light.key).setOrigin(0.5, 0).setDepth(1.1).setVisible(false);
    this.sparks = scene.add.graphics().setDepth(3.5);
  }

  hit() { this.flashUntil = this.ray.time + 0.075; }

  render(player: Point) {
    const b = this.ray;
    const { action, progress: p, time, position: at, heading, side } = b;
    this.floor.clear();
    this.sparks.clear();
    this.beam.setVisible(b.immune);
    this.shards.forEach(s => s.setVisible(false));
    if (action === "dead") return;
    this.drawRushFire();
    this.telegraph();
    if (action === "warn") {
      const color = safeInWave(player, b.wave) ? ice : warm;
      this.sparks.lineStyle(3, 0x152638).strokeCircle(player.x, player.y, 6)
        .fillStyle(color).fillCircle(player.x, player.y, 5).fillStyle(ivory).fillCircle(player.x, player.y, 2);
    }
    const c = this.skin.context;
    c.clearRect(0, 0, 512, 512);
    c.save();
    c.translate(256, 256);
    c.scale(1.55, 1.55);
    const wind = Math.sin(p * Math.PI / 2);
    const wingLift = action === "lift" ? wind : action === "wingWarn" ? 1 : action === "sweep" ? (1-p)**3 : 0;
    paintRay(c, {
      time, gold: 1 - (1 - b.gold) ** 2,
      lift: -side * wingLift,
      sweep: action === "sweep" ? -side * Math.sin(p * Math.PI) : 0,
      fold: action === "fold" ? wind : action === "open" ? 1-wind : 0,
      glide: action === "brace" ? wind : action === "rush" ? 1
        : action === "return" && at !== center ? 0.55 : 0,
      flare: action === "warn" ? p : action === "shock" ? 1-p : 0,
    });
    c.restore();
    this.skin.refresh();
    this.body.setVisible(!b.immune);
    const rotation = heading - Math.PI/2;
    const lift = 33 + Math.sin(time*3.2) * 4 - (action === "brace" ? p*17 : action === "rush" ? 17 : 0);
    this.body.setPosition(at.x, Math.max(58, at.y - lift)).setRotation(rotation).setScale(1/1.55);
    this.shadow.setPosition(at.x, at.y).setRotation(rotation).setScale(0.61, 0.39);
    let veil = 0;
    if (b.immune) {
      veil = paintPillar(this.light.context, c.canvas, this.body.y, this.body.displayWidth, p);
      this.light.refresh();
    }
    this.shadow.setAlpha(0.29 * (1 - veil * 0.88));
    if (time < this.flashUntil) this.body.setTintFill(ivory);
    else this.body.clearTint();
    // 最后两波要能看清身下的安全瓣。
    this.body.setAlpha((action === "warn" || action === "shock") && b.wave >= 2 ? 0.56 : 1);
    const { key } = featherStyles[b.phase];
    b.feathers.forEach(({ point, angle }, i) => {
      const shard = this.shards[i] ??= this.scene.add.image(0, 0, key)
        .setOrigin(featherFrame.center / featherFrame.width, 0.5).setDepth(3.6);
      if (shard.texture.key !== key) shard.setTexture(key);
      shard.setVisible(true).setPosition(point.x, point.y).setRotation(angle);
    });
  }

  private drawRushFire() {
    const g = this.floor;
    const { radius, lifetime, fade } = rush.fire;
    const stride = 24;
    for (const { origin, head, tail, heading, age, start, end } of this.ray.burningTrails) {
      const cap = (p: Point, angle: number) => Array.from({ length: 9 }, (_, i) =>
        along(p, angle + Math.PI * i / 8, radius));
      const footprint = [...cap(tail, heading + Math.PI / 2), ...cap(head, heading - Math.PI / 2)];
      g.fillStyle(0x985416, 0.49).fillPoints(footprint, true);
      g.lineStyle(4, 0xff9c20, 0.58).strokePoints(footprint, true);
      g.lineStyle(1.5, 0xffd081, 0.9).strokePoints(footprint, true);
      g.lineStyle(9, 0xffa21d, 0.58).lineBetween(tail.x, tail.y, head.x, head.y);
      g.lineStyle(3, 0xffe786, 0.85).lineBetween(tail.x, tail.y, head.x, head.y);

      // 火舌固定在经过的地砖上，随各自的燃烧时间衰减。
      for (let d = Math.ceil(start / stride) * stride; d < end; d += stride) {
        const elapsed = age - d / rush.speed[1];
        const heat = Math.min(1, Math.max(0, (lifetime - elapsed) / fade));
        const seed = d / stride;
        const sway = Math.sin(seed * 1.8);
        const base = along(along(origin, heading, d), heading + Math.PI / 2, sway * radius * 0.48);
        const flicker = 0.5 + 0.5 * Math.sin(elapsed * 23 - seed * 2.4);
        const height = (16 + 20 * flicker) * heat;
        const tipX = base.x + 8 * sway;
        const width = 8 + 6 * heat;
        const { x, y } = base;
        g.fillStyle(0xffa223, 0.32 * heat).fillEllipse(x, y - height * 0.26, width * 2.5, height * 1.08);
        g.fillStyle(0xffb533, 0.92 * heat).fillPoints([
          { x: x - width * 0.7, y }, { x: x - width, y: y - height * 0.18 },
          { x: x - width * 0.9, y: y - height * 0.38 }, { x: x - width * 0.45, y: y - height * 0.56 },
          { x: tipX - 3, y: y - height * 0.77 }, { x: tipX, y: y - height },
          { x: tipX + 5, y: y - height * 0.75 }, { x: x + width * 0.49, y: y - height * 0.47 },
          { x: x + width, y: y - height * 0.64 }, { x: x + width * 0.92, y: y - height * 0.34 },
          { x: x + width * 0.7, y: y - height * 0.11 }, { x, y: y + 2 },
        ], true);
        g.fillStyle(0xffee91, 0.92 * heat).fillPoints([
          { x: x - width * 0.55, y }, { x: x - width * 0.58, y: y - height * 0.26 },
          { x: tipX, y: y - height * 0.62 }, { x: x + width * 0.24, y: y - height * 0.26 },
          { x: x + width * 0.56, y: y - height * 0.36 }, { x: x + width * 0.32, y: y - 2 },
        ], true);
        const spark = (elapsed * 2.8 + seed * 0.37) % 1;
        g.fillStyle(ivory, (1 - spark) * heat).fillCircle(
          tipX + sway * spark * 12, base.y - height * 0.7 - spark * 19, 1.5 + (seed % 3) * 0.4,
        );
      }
    }
  }

  private telegraph() {
    const { action, position: at, heading, progress: p, endpoint, sweepCenter, phase, time } = this.ray;
    const g = this.floor;
    if (action === "wingWarn" || action === "sweep") {
      const active = action === "sweep";
      const edge = Array.from({length: 41}, (_, i) =>
        along(at, sweepCenter + (i / 40 - 0.5) * wing.arc[phase], wing.radius[phase]));
      const area = [at, ...edge];
      g.fillStyle(active ? 0xff884a : warm, active ? 0.72 : 0.16 + p*0.25).fillPoints(area, true);
      g.lineStyle(2, warm).strokePoints(area, true);
      g.lineStyle(active ? 7 : 3, ivory).strokePoints(edge.slice(0, Math.max(2, Math.ceil(41*p))));
    } else if (action === "brace" || action === "rush") {
      const offset = (point: Point, side: number) => along(point, heading + side * Math.PI/2, rush.radius);
      const route = [offset(at, 1), offset(endpoint, 1), offset(endpoint, -1), offset(at, -1)];
      const active = action === "rush";
      g.fillStyle(active ? ice : warm, active ? 0.54 : 0.15 + p*0.28).fillPoints(route, true);
      g.lineStyle(2, active ? ivory : warm).strokePoints(route, true);
      for (let d = 45 + time * 125 % 56; d < distance(at, endpoint); d += 56) {
        const tip = along(at, heading, d);
        for (const s of [-1, 1]) {
          const tail = along(tip, heading + s*2.35, 21);
          g.lineStyle(4, ivory).lineBetween(tail.x, tail.y, tip.x, tip.y);
        }
      }
    } else if (action === "fold" || action === "open") {
      const { edge, core } = featherStyles[phase];
      for (const angle of this.ray.rays) {
        const to = trackEnd(at, angle, roof.edge, roof.edge * 2);
        g.lineStyle(4, edge, 0.46 + p*0.39).lineBetween(at.x, at.y, to.x, to.y);
        g.lineStyle(1.4, core, 0.67 + p*0.33).lineBetween(at.x, at.y, to.x, to.y);
        const spot = along(at, angle, 85 + p*50);
        g.fillStyle(edge).fillCircle(spot.x, spot.y, 5);
        g.fillStyle(core).fillCircle(spot.x, spot.y, 3.5);
      }
    } else if (action === "return") {
      const alpha = 0.5 + Math.cos(time*12)*0.15;
      const spot = ring(inner*2/3);
      g.fillStyle(gold, alpha).fillPoints(spot, true);
      g.lineStyle(4, ivory).strokePoints(spot);
      g.lineStyle(2, 0xe58b1c).strokePoints(ring(inner));
      g.lineStyle(5, ivory).strokePoints(ring(inner, -Math.PI/2, p*turn));
      g.fillStyle(ivory).fillCircle(center.x, center.y, 11 + alpha*12);
      g.lineStyle(4, gold, 0.78).lineBetween(at.x, at.y, center.x, center.y);
    } else if (action === "pillar" && p < 0.2) {
      g.lineStyle(5, ivory, 1-p*5).strokePoints(ring(inner + p*1700));
    } else if (action === "warn" || action === "shock") this.tide();
  }

  private tide() {
    const { wave, action, progress: p } = this.ray;
    const g = this.floor;
    const { inner: a, outer: b } = tide.waves[wave];
    const flash = action === "shock";
    const alpha = flash ? 0.77 : 0.24 + p*0.31;
    const color = flash ? 0xff6529 : 0xc52652;
    const h = tide.halfAngle;
    // 一块内盘、一个外环与八个间隙共同填满危险面。安全瓣边缘与脚底判定同源。
    g.fillStyle(color, alpha).fillPoints(ring(a), true);
    for (let i = 0; i < tide.petals; i++) {
      const t = i*spacing + rotation(wave);
      const sector = (lo: number, hi: number, start: number, width: number) =>
        [...ring(hi, start, width, 16), ...ring(lo, start + width, -width, 16)];
      g.fillStyle(color, alpha).fillPoints(sector(b, roof.edge, t-h, spacing), true)
        .fillPoints(sector(a, b, t+h, spacing-2*h), true);
      const safe = sector(a,b,t-h,2*h);
      g.fillStyle(0x22e4ce, 0.18).fillPoints(safe, true);
      g.lineStyle(5, 0x137285).strokePoints(safe, true);
      g.lineStyle(2.5, ice).strokePoints(safe, true);
      const {x,y} = floorPoint((a+b)/2,t);
      g.fillStyle(0x137285).fillPoints([{x,y:y-9},{x:x+7,y},{x,y:y+9},{x:x-7,y}], true);
      g.fillStyle(ivory).fillCircle(x,y,3);
      const spoke = floorPoint(roof.edge, t + spacing/2);
      g.lineStyle(flash ? 5 : 1, ivory, flash ? 0.95 : 0.52).lineBetween(center.x,center.y,spoke.x,spoke.y);
    }
    g.lineStyle(flash ? 5 : 3, ivory).strokePoints(ring(roof.edge, -Math.PI/2, turn*(flash ? 1 : p)));
    if (flash) g.lineStyle(5, ivory, 1-p).strokePoints(ring(roof.edge*p));
  }

  dissolve() {
    this.scene.tweens.add({targets: [this.body, this.shadow], alpha: 0, duration: 560});
    const at = this.ray.position;
    for (let i = 0; i < 42; i++) {
      const to = along(at, i * 2.4, 44 + i*3);
      const mote = this.scene.add.circle(at.x, at.y-32, 2+i%4, i%2 ? gold : ivory).setDepth(4);
      this.scene.tweens.add({targets: mote, x: to.x, y: to.y-79, alpha: 0, duration: 620+i*9,
        onComplete: () => mote.destroy() });
    }
  }
}
