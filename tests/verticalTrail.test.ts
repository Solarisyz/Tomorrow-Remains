import type Phaser from "phaser";
import { expect, it } from "vitest";
import { TipTrail, thrustTrail } from "../src/combat/SwordTrail";

it("纵向光带沿剑尖采样点绘制，下劈冲击环与当前剑尖重合，切段时清空", () => {
  const trail = new TipTrail();
  const strokes: number[][] = [];
  const rings: number[][] = [];
  let origin = [0, 0];
  const pen = {
    setPosition(x: number, y: number) { origin = [x, y]; return this; },
    setRotation() { return this; },
    fillStyle() { return this; },
    fillPoints(points: { x: number; y: number }[]) {
      strokes.push(points.map(p => p.y + origin[1]));
    },
    fillCircle() { return this; },
    lineStyle() { return this; },
    strokeEllipse(x: number, y: number) { rings.push([x + origin[0], y + origin[1]]); },
    fillTriangle() { return this; },
  } as unknown as Phaser.GameObjects.Graphics;

  trail.draw(pen, { x: 5, y: 210 }, 2, 0, 0);
  trail.draw(pen, { x: 12, y: 120 }, 2, 0.7, 0);
  expect(origin).toEqual([12, 120]);
  expect(Math.max(...strokes[0])).toBe(210);
  expect(rings).toHaveLength(0);
  trail.draw(pen, { x: 18, y: 80 }, 3, 0.3, 0);
  trail.draw(pen, { x: 30, y: 150 }, 3, 0.65, 0);
  expect(Math.min(...strokes.at(-1)!)).toBe(80);
  expect(Math.max(...strokes.at(-1)!)).toBe(150);
  expect(rings).toEqual([[30, 150]]);
});

it("突刺等比展开，完全伸展时剑气尖端距模型剑尖 30 个世界像素", () => {
  const shapes: number[][] = [];
  const pen = {
    setPosition(x: number, y: number) {
      expect([x, y]).toEqual([120, 240]);
      return this;
    },
    setRotation(angle: number) { expect(angle).toBeCloseTo(Math.PI); },
    fillStyle() { return this; },
    fillPoints(points: { x: number; y: number }[]) {
      shapes.push([points[2].x, points[1].y]);
    },
    lineStyle() { return this; },
    lineBetween() { return this; },
  } as unknown as Phaser.GameObjects.Graphics;
  for (const swing of [0.2, 0.4, 1]) {
    thrustTrail(pen, { x: 120, y: 240 }, { x: -1, y: 0 }, 1, swing, 0);
  }
  expect(shapes[3]).toEqual([30, 8]);
  expect(shapes[6]).toEqual(shapes[3]);
  expect(shapes[0][0] / shapes[0][1]).toBeCloseTo(30 / 8);
});

it.each([[-1,-1], [1,-1], [-1,1], [1,1]])("斜向 (%i,%i) 上挑跟随剑尖，下劈落地时产生冲击环", (x, y) => {
  const trail = new TipTrail();
  const rings: number[][] = [];
  let strokes = 0;
  let origin: number[] = [];
  const pen = {
    depth: 4,
    setPosition(x: number, y: number) { origin = [x, y]; return this; },
    setRotation() { return this; },
    fillStyle() { return this; },
    fillPoints() { strokes++; },
    fillCircle() { return this; },
    lineStyle() { return this; },
    strokeEllipse() { rings.push(origin); },
    fillTriangle() { return this; },
  } as unknown as Phaser.GameObjects.Graphics;
  const facing = { x, y };
  trail.render(pen, { x: 10, y: 50 }, facing, 2, 1, 0, 0);
  trail.render(pen, { x: 25, y: 5 }, facing, 2, 1, 1, 0);
  expect(origin).toEqual([25, 5]);
  expect(strokes).toBe(3);
  trail.render(pen, { x: 25, y: 5 }, facing, 3, 1, 0.5, 0);
  expect(rings).toHaveLength(0);
  trail.render(pen, { x: 30, y: 80 }, facing, 3, 1, 0.6, 0);
  expect(strokes).toBe(6);
  expect(rings).toEqual([[30, 80]]);
});
