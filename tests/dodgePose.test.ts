import { expect, it } from "vitest";
import { dodgeFrame } from "../src/player/DodgePose";
import { combatConfig } from "../src/config/combat";
import game from "../src/config/game.json";

it("闪避距离减半，同时保留动作时长与无敌窗口", () => {
  const { dodgeDuration, invulnerableTime, dodgeSpeedMultiplier } = combatConfig;
  expect(dodgeDuration).toBe(0.45);
  expect(invulnerableTime).toBe(0.25);
  expect(game.player.moveSpeed * dodgeDuration * dodgeSpeedMultiplier).toBeCloseTo(146.25);
});

it("八向闪避各有四个阶段，左右镜像，脚底锚点位于帧内", () => {
  const views = new Set<string>();
  for (let dir = 0; dir < 8; dir++) {
    const frames = [0, 0.25, 0.55, 0.9].map(t => dodgeFrame(dir, t));
    expect(new Set(frames.map(f => f.key)).size).toBe(4);
    views.add(frames[0].key + ":" + frames[0].flip);
    for (const f of frames) {
      expect(f.originX > 0 && f.originX < 1).toBe(true);
      expect(f.originY > 0 && f.originY < 1).toBe(true);
      expect(f.flip).toBe([3, 4, 5].includes(dir));
    }
  }
  expect(views.size).toBe(8);
});
