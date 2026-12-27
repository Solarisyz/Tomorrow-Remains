import { drawThunder } from "./ThunderEffect";
import type Phaser from "phaser";
import type { Point } from "../core/contracts";
import { skills } from "../config/build";
import type { SkillController } from "../skills/SkillController";

type Ink = Phaser.GameObjects.Graphics;
const tau = 2 * Math.PI;
const colors = {
  counter: 0xffdf84, shield: 0x37ecff, gravity: 0xc997ff,
  quake: 0xffa34e, aftercut: 0xcf9bff,
  thunder: 0xffcf55, explosion: 0x45cfff, spin: 0xdaafff,
};

function vortex(g: Ink, { x, y }: Point, radius: number, t: number, alpha: number) {
  g.fillStyle(0x3e1e87, 0.36 * alpha).fillCircle(x, y, radius)
    .lineStyle(2, colors.gravity, 0.85 * alpha).strokeCircle(x, y, radius);
  for (let i = 0; i < 5; i++) {
    const start = i * tau / 5 + t * 4;
    for (let j = 0; j < 14; j++) {
      const a = start - j * 0.15;
      const r = radius * (0.96 - 0.06 * j);
      g.lineStyle(2 + j * 0.35, j < 8 ? 0xa763ff : 0xe1adff, alpha * (0.15 + j * 0.035))
        .lineBetween(x + r * Math.cos(a), y + r * Math.sin(a),
          x + (r - radius * 0.06) * Math.cos(a - 0.15), y + (r - radius * 0.06) * Math.sin(a - 0.15));
    }
  }
  g.fillStyle(0x160d37, alpha).fillCircle(x, y, 14).lineStyle(2, 0xffdbff, alpha).strokeCircle(x, y, 15);
}

export function drawZones(controller: SkillController, position: Point, rear: Ink, front: Ink) {
  const { cast, zones, run, resonance } = controller;
  if (resonance.charges) {
    for (let i = 0; i < resonance.charges; i++) {
      const a = resonance.remaining * 4 + i * Math.PI;
      const x = position.x + 36 * Math.cos(a);
      const y = position.y - 36 + 13 * Math.sin(a);
      const pen = Math.sin(a) < 0 ? rear : front;
      pen.fillStyle(0x23aeff,0.28).fillCircle(x,y,11)
        .fillStyle(0xbafaff).fillTriangle(x,y-10,x-4,y,x+4,y).fillTriangle(x,y+10,x-4,y,x+4,y)
        .fillStyle(0xffffff).fillTriangle(x-10,y,x,y-3,x,y+3).fillTriangle(x+10,y,x,y-3,x,y+3);
    }
  }
  if (run.shield > 0 || (cast?.id === "shield" && !cast.fired)) {
    const x = position.x, y = position.y - 34;
    const r = 45 * (cast?.id === "shield" ? Math.min(1, cast.time / skills.shield.timing[0]) : 1);
    rear.fillStyle(0x25d4ff, 0.14).fillCircle(x, y, r);
    front.lineStyle(2, colors.shield, 0.9).strokeCircle(x, y, r);
    for (let i = 0; i < 6; i++) {
      const a = tau * i / 6;
      front.lineStyle(4, 0xbcffff, 0.78).beginPath().arc(x, y, r + 4, a + 0.14, a + 0.9).strokePath();
    }
  }
  if (cast?.id === "counter" && !controller.recovery) {
    const a = Math.atan2(cast.aim.y, cast.aim.x);
    const x = position.x, y = position.y - 34;
    front.lineStyle(6, colors.counter, 0.55).beginPath().arc(x, y, 49, a - 1.1, a + 1.1).strokePath()
      .lineStyle(2, 0xfffbe5, 1).beginPath().arc(x, y, 49, a - 1.1, a + 1.1).strokePath();
  }
  if (cast?.center && (cast.id === "gravity" || cast.id === "thunder") && !cast.fired) {
    const { x, y } = cast.center;
    const r = skills[cast.id].radius[cast.level];
    const t = cast.time / skills[cast.id].timing[0];
    const color = colors[cast.id];
    rear.fillStyle(color, 0.08).fillCircle(x, y, r).lineStyle(2, color, 0.85).strokeCircle(x, y, r)
      .lineStyle(2, 0xffffff, 0.9).strokeCircle(x, y, r * (1 - t));
    if (cast.id === "thunder" && cast.mutation === "b") rear.strokeCircle(x, y, skills.thunder.core);
  }
  for (const [target, remaining] of zones.paralyzed) {
    const { x, y } = target.position;
    const top = y - 60 + 3 * Math.sin(remaining * 20);
    const alpha = Math.min(1, remaining * 6);
    front.fillStyle(0x402746, 0.8 * alpha).fillCircle(x, top, 12)
      .lineStyle(1.5, 0xffdb60, alpha).strokeCircle(x, top, 12)
      .fillStyle(0xffef73, alpha)
      .fillTriangle(x + 4, top - 10, x - 6, top + 2, x + 2, top + 2)
      .fillTriangle(x - 4, top + 10, x - 2, top - 2, x + 6, top - 2);
  }
  const field = zones.field;
  if (field) vortex(rear, field.center, field.radius, -field.remaining, Math.min(1, field.remaining * 3));
  for (const { from, to, age } of controller.trails) {
    const alpha = 1 - age / 0.14;
    front.lineStyle(22, 0x2ebaff, alpha * 0.4).lineBetween(from.x, from.y - 35, to.x, to.y - 35)
      .lineStyle(5, 0xcdffff, alpha).lineBetween(from.x, from.y - 35, to.x, to.y - 35);
  }
  for (const f of zones.flashes) {
    const { x, y } = f.center, t = f.age / 0.32, fade = 1 - t;
    const color = colors[f.id];
    if (f.id === "aftercut") {
      const r = f.radius;
      rear.fillStyle(color,0.13 * fade).fillCircle(x,y,r).lineStyle(1,color,fade).strokeCircle(x,y,r);
      for (const sign of [-1,1]) {
        const a = t * 3 + (sign < 0 ? Math.PI : 0);
        front.lineStyle(7*fade,color,fade).beginPath().arc(x,y-18,r*0.89,a,a+2.3).strokePath()
          .lineStyle(2,0xffffff,fade).beginPath().arc(x,y-18,r*0.91,a,a+2.1).strokePath();
        const dx = r * 0.86, dy = r * sign * 0.48;
        front.fillStyle(color,fade).fillTriangle(x-dx,y-dy-18,x+dx,y+dy-18,x,y-12)
          .lineStyle(2,0xfffaff,fade).lineBetween(x-dx,y-dy-18,x+dx,y+dy-18);
      }
      continue;
    }
    if (f.id === "quake") {
      const r = f.radius;
      rear.fillStyle(color,0.14*fade).fillCircle(x,y,r).lineStyle(2,color,fade).strokeCircle(x,y,r)
        .lineStyle(8*fade,0xffd482,fade).strokeCircle(x,y,r*(1-fade**4));
      for (let i=0; i<10; i++) {
        const a = i*tau/10 + f.instance;
        const d = r * (0.75 + 0.2 * Math.cos(i*4));
        const dx = Math.cos(a)*d, dy = Math.sin(a)*d;
        const mid = { x:x+dx*0.6+dy*0.08, y:y+dy*0.6-dx*0.08 };
        rear.lineStyle(4*fade,0xff873d,fade).lineBetween(x,y,mid.x,mid.y)
          .lineStyle(2,0xfff5a4,fade).lineBetween(mid.x,mid.y,x+dx,y+dy);
        const top = y+dy-30*Math.sin(Math.PI*t);
        front.fillStyle(0xffdb6a,fade).fillTriangle(x+dx-3,top,x+dx+3,top,x+dx,top-10);
      }
      continue;
    }
    if (f.id === "gravity" && !field) vortex(rear, f.center, f.radius, f.age, fade);
    if (f.id === "thunder") {
      drawThunder(rear, front, f);
      continue;
    }
    rear.fillStyle(color, fade * 0.18).fillCircle(x, y, f.radius)
      .lineStyle(2, color, fade).strokeCircle(x, y, f.radius);
    front.lineStyle(6 * fade, color, fade).strokeCircle(x, y, f.radius * Math.sqrt(t));
    for (let i = 0; i < 12; i++) {
      const a = tau * i / 12 + 0.23, dx = Math.cos(a) * f.radius, dy = Math.sin(a) * f.radius;
      front.lineStyle(2, 0xfff9e8, fade).lineBetween(x + dx * t, y + dy * t,
        x + dx * (t + fade * 0.3), y + dy * (t + fade * 0.3));
    }
  }
}
