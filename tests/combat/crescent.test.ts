import { expect, it } from "vitest";
import { crescentScale, crossesCrescent } from "../../src/skills/CrescentShape";
import { skills } from "../../src/config/build";

const { half, expand } = skills.wave.crescent;
const origin = { x: 0, y: 0 };
const launch = 100;
const hit = (x: number, y: number, from: number, to: number) =>
  crossesCrescent(origin, { x: 1, y: 0 }, { x, y }, launch, from, to);

it("月牙尺寸按原图的 1.5 倍展开，主刃以外的光晕不命中", () => {
  expect(half * crescentScale(0)).toBeCloseTo(32.64 * 0.45 * 1.5);
  expect(half * crescentScale(expand)).toBeCloseTo(48.96);
  expect(hit(89, 40, 0, launch)).toBe(false);
  expect(hit(105, 40, launch, launch + expand)).toBe(true);
  expect(hit(200, 48.95, 170, 255)).toBe(true);
  expect(hit(200, 48.97, 170, 255)).toBe(false);
});

it("左右弧尖滞后于刃心，凹面内的空隙不命中", () => {
  for (const side of [-1, 1]) {
    expect(hit(198, side * 47, 195, 200)).toBe(false);
    expect(hit(198, side * 47, 200, 240)).toBe(true);
  }
  expect(hit(165, 0, 195, 200)).toBe(false);
  expect(hit(180, 0, 195, 200)).toBe(true);
});

it("八向低帧率跨越目标时按照相同轮廓扫掠", () => {
  for (let i = 0; i < 8; i++) {
    const aim = { x: Math.cos(i * Math.PI / 4), y: Math.sin(i * Math.PI / 4) };
    for (const side of [-50, -45, 0, 45, 50]) {
      const point = { x: 220 * aim.x - side * aim.y, y: 220 * aim.y + side * aim.x };
      expect(crossesCrescent(origin, aim, point, launch, 160, 280)).toBe(Math.abs(side) < 49);
    }
  }
});
