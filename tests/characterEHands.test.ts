import { expect, it } from "vitest";
import { characterEHand, characterERunRows } from "../src/player/CharacterEHands";

it("朝右待机把剑挂到自然下垂的右手", () => {
  expect(characterEHand(0)).toEqual({ x: 205, y: 309 });
});

it("朝右跑步的六帧都改挂到后摆的右拳", () => {
  const rightHands = [
    { x: 91, y: 102 }, { x: 100, y: 106 }, { x: 114, y: 110 },
    { x: 104, y: 114 }, { x: 104, y: 117 }, { x: 91, y: 101 },
  ];
  expect(rightHands.map((_, step) => characterEHand(0, step))).toEqual(rightHands);
});

it("左向镜像和其它方向保留原握点", () => {
  expect(characterERunRows).toEqual([0, 1, 2, 1, 0, 4, 3, 4]);
  expect(characterEHand(4)).toEqual({ x: 190, y: 249 });
  expect(characterEHand(4, 0)).toEqual({ x: 192, y: 91 });
  expect(characterEHand(1, 0)).toEqual({ x: 185, y: 108 });
  expect(characterEHand(7, 0)).toEqual({ x: 186, y: 72 });
});
