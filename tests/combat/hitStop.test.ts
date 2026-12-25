import { expect, it } from "vitest";
import { HitStop } from "../../src/combat/HitStop";

const hit = { kind: "normal", segment: 1, applied: 24 } as const;

function frozenFrames(stop: HitStop, fps: number) {
  for (let i = 0; i < fps; i++) {
    stop.advance(1 / fps);
    if (!stop.frozen) return i;
  }
  throw Error("顿帧未结束");
}

it.each([30, 60, 120, 144])("%i Hz 下按时间顿帧，同帧群攻取最长时间", fps => {
  const stop = new HitStop();
  for (const segment of [1, 2, 3]) {
    stop.request({ ...hit, segment });
    stop.request(hit);
    expect(frozenFrames(stop, fps)).toBe(Math.round(fps * (segment === 3 ? 0.06 : 0.033)));
  }
});

it("未扣血和玩家受伤不触发顿帧，重置清除技能命中的剩余时间", () => {
  const stop = new HitStop();
  stop.request({ ...hit, applied: 0 });
  stop.request({ ...hit, kind: "enemy" });
  expect(frozenFrames(stop, 60)).toBe(0);
  stop.request({ ...hit, kind: "skill", segment: 0 });
  stop.advance(1 / 60);
  expect(stop.frozen).toBe(true);
  stop.reset();
  expect(frozenFrames(stop, 60)).toBe(0);
});
