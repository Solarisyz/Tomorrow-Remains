import type Phaser from "phaser";
import { paintPillar, pillarFrame } from "../assets/sky-ray/PillarArt";
import { featherFrame, featherStyles, paintFeather, paintRay } from "../assets/sky-ray/RayArt";
import { roof, skyRay } from "../config/skyRay";
import type { Point } from "../core/contracts";
import { along, floorPoint, rotation, safeInWave, spacing } from "../levels/Rooftop";
import type { SkyRay } from "./SkyRay";
import { SkyRayMotion, smooth, wingTip, type RayFrame } from "./SkyRayMotion";
import { capsule, drawFan, drawOuterTide, drawRelease, drawRush, drawSweep, drawTideBolt, glint } from "./SkyRayEffects";

const { center, inner } = roof;
const { tide, rush } = skyRay;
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
  private readonly motion = new SkyRayMotion();
  private readonly air: Phaser.GameObjects.Graphics;
  private lastAction?: SkyRay["action"];
  private dimming = 0;
  private previousDimming = 0;
  private release?: "rush" | "open";
  private readonly trails: { time: number; point: Point }[][] = [[], []];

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
    this.air = scene.add.graphics().setDepth(1.2);
    this.sparks = scene.add.graphics().setDepth(3.5);
  }

  hit() { this.flashUntil = this.ray.time + 0.075; }

  render(player: Point) {
    const b = this.ray;
    const { action, progress: p, time, position: at } = b;
    this.air.clear();
    this.floor.clear();
    this.sparks.clear();
    this.beam.setVisible(b.immune);
    this.shards.forEach(s => s.setVisible(false));
    if (action === "dead") return;
    this.drawRushFire();
    if (this.lastAction !== action) {
      const last = this.lastAction;
      this.previousDimming = this.dimming;
      this.release = action === "rest" && (last === "rush" || last === "open") ? last : undefined;
      if (action === "return" || action === "turn") {
        for (const trace of this.trails) trace.length = 0;
      }
      this.lastAction = action;
    }
    const hit = Math.max(0, (this.flashUntil - time) / 0.075);
    const frame = this.motion.sample(b, hit);
    this.drawWingTrails(frame);
    this.telegraph(frame);
    if (this.release) drawRelease(this.floor, b, this.release);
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
    paintRay(c, frame.pose);
    c.restore();
    this.skin.refresh();
    this.body.setVisible(!b.immune);
    const { rotation, center: body } = frame;
    this.body.setPosition(body.x, body.y).setRotation(rotation).setScale(1/1.55);
    this.shadow.setPosition(at.x, at.y).setRotation(rotation).setScale(0.61, 0.39);
    let veil = 0;
    if (b.immune) {
      veil = paintPillar(this.light.context, c.canvas, this.body.y, this.body.displayWidth, p);
      this.light.refresh();
    }
    // 最后两波的安全瓣在翼下，末波进一步淡化本体和投影，露出边界。
    const nearTide = (action === "warn" || action === "shock") && b.wave >= tide.waves.length - 2;
    const finalTide = nearTide && b.wave === tide.waves.length - 1;
    const dimming = finalTide ? 0.62 : nearTide ? 0.44 : 0;
    this.dimming = this.previousDimming + (dimming - this.previousDimming) * smooth(b.elapsed / 0.16);
    this.shadow.setAlpha((0.29 - this.dimming * 0.27) * (1 - veil * 0.88));
    if (hit > 0.55) this.body.setTintFill(ivory);
    else this.body.clearTint();
    this.body.setAlpha(1 - this.dimming);
    const { key } = featherStyles[b.phase];
    b.feathers.forEach(({ point, angle, volley }, i) => {
      const shard = this.shards[i] ??= this.scene.add.image(0, 0, key)
        .setOrigin(featherFrame.center / featherFrame.width, 0.5).setDepth(3.6);
      if (shard.texture.key !== key) shard.setTexture(key);
      // 同轮只能命中一次。其余晶羽继续飞行，但熄灭尾光。
      shard.setVisible(true).setPosition(point.x, point.y).setRotation(angle)
        .setAlpha(volley.spent ? 0.26 : 1).setScale(volley.spent ? 0.78 : 1);
    });
  }

  private drawRushFire() {
    const g = this.floor;
    const { radius, lifetime, fade } = rush.fire;
    const stride = 24;
    for (const { origin, head, tail, heading, age, start, end } of this.ray.burningTrails) {
      const footprint = capsule(tail, head, heading, radius);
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

  private drawWingTrails(frame: RayFrame) {
    const { action, side, time, gold } = this.ray;
    const color = gold ? 0xff9f1f : 0x27caff;
    const g = this.air;
    for (const sign of [-1, 1]) {
      const trace = this.trails[sign > 0 ? 1 : 0];
      const cutting = action === "sweep" && sign === -side;
      const active = cutting || action === "rush" || action === "open" ||
        (action === "return" && frame.pose.glide > 0.1);
      while (trace.length && time - trace[0].time > 0.135) trace.shift();
      if (active && time - (trace.at(-1)?.time ?? -1) >= 1/144) {
        trace.push({ time, point: wingTip(frame, sign) });
      }
      for (let i = 1; i < trace.length; i++) {
        const a = trace[i-1].point, b = trace[i].point;
        const u = 1 - (time - trace[i-1].time) / 0.135;
        g.lineStyle(18*u, color, 0.38*u).lineBetween(a.x, a.y, b.x, b.y)
          .lineStyle(5*u, ivory, 0.96*u).lineBetween(a.x, a.y, b.x, b.y);
      }
    }
  }

  private telegraph(frame: RayFrame) {
    const { action, position: at, progress: p, time } = this.ray;
    const g = this.floor;
    if (action === "lift" || action === "wingWarn" || action === "sweep") {
      drawSweep(g, this.air, this.ray, frame);
    } else if (action === "brace" || action === "rush") {
      drawRush(g, this.air, this.ray, frame);
    } else if (action === "fold" || action === "open") {
      drawFan(g, this.air, this.ray, frame, featherStyles[this.ray.phase]);
    } else if (action === "return") {
      const alpha = 0.5 + Math.cos(time*12)*0.15;
      const spot = ring(inner*2/3);
      g.fillStyle(gold, alpha).fillPoints(spot, true);
      g.lineStyle(4, ivory).strokePoints(spot);
      g.lineStyle(2, 0xe58b1c).strokePoints(ring(inner));
      g.lineStyle(5, ivory).strokePoints(ring(inner, -Math.PI/2, p*turn));
      for (let i = 0; i < 16; i++) {
        const angle = turn * i / 16 + time * 0.65;
        const size = i % 4 === 0 ? 20 : 9;
        const from = floorPoint(inner - size, angle);
        const to = floorPoint(inner + size, angle);
        g.lineStyle(2, ivory, 0.94).lineBetween(from.x, from.y, to.x, to.y);
        const radius = inner * (1 - ((time * 0.84 + i * 0.36) % 1));
        glint(g, floorPoint(radius, angle), 5 * Math.sin(Math.PI * radius / inner), gold);
      }
      glint(g, center, 19 + p*13, gold);
      g.lineStyle(4, gold, 0.78).lineBetween(at.x, at.y, center.x, center.y);
    } else if (action === "pillar" && p < 0.2) {
      g.lineStyle(5, ivory, 1-p*5).strokePoints(ring(inner + p*1700));
    } else if (action === "warn" || action === "shock") this.tide();
  }

  private tide() {
    const { wave, action, progress: p } = this.ray;
    const g = this.floor;
    const { inner: a, outer: b, halfAngle: h } = tide.waves[wave];
    const flash = action === "shock";
    const alpha = flash ? 0.79 - 0.44*p : 0.24 + p*0.31;
    const color = flash ? 0xff6529 : 0xc52652;
    // 内盘、外环和四处瓣间隙共同填满危险面。边界和伤害判定使用同一组角度。
    g.fillStyle(color, alpha).fillPoints(ring(a), true);
    const sector = (lo: number, hi: number, start: number, width: number) =>
      [...ring(hi, start, width, 16), ...ring(lo, start + width, -width, 16)];
    for (let i = 0; i < tide.petals; i++) {
      const t = i*spacing + rotation(wave);
      g.fillStyle(color, alpha).fillPoints(sector(b, roof.edge, t-h, spacing), true)
        .fillPoints(sector(a, b, t+h, spacing-2*h), true);
    }
    drawOuterTide(g, this.ray);
    for (let i = 0; i < tide.petals; i++) {
      const t = i*spacing + rotation(wave);
      drawTideBolt(g, this.ray, i);
      if (flash) {
        const r = roof.edge * (1 - (1-p)**2);
        const edge = ring(r, t+h, spacing-2*h, 16);
        g.lineStyle(12, gold, 0.72*(1-p)).strokePoints(edge).lineStyle(3, ivory, 1-p).strokePoints(edge);
      }
      const safe = sector(a,b,t-h,2*h);
      g.fillStyle(0x22e4ce, 0.18).fillPoints(safe, true);
      g.lineStyle(5, 0x137285).strokePoints(safe, true);
      g.lineStyle(2.5, ice).strokePoints(safe, true);
      const {x,y} = floorPoint((a+b)/2,t);
      g.fillStyle(0x075069).fillPoints([{x,y:y-11},{x:x+9,y},{x,y:y+11},{x:x-9,y}], true);
      glint(g, { x, y }, 6, ice);
    }
    g.lineStyle(flash ? 5 : 3, ivory).strokePoints(ring(roof.edge, -Math.PI/2, turn*(flash ? 1 : p)));
  }

  get finalFrame() {
    return { body: this.body, skin: this.skin };
  }
}
