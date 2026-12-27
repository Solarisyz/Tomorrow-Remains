import { gardenMonsters } from "../config/skyGarden";
import type { Point } from "../core/contracts";

type Stage = "idle" | "hunt" | "windup" | "lunge" | "recover" | "stun";
const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

// 以落脚点为原点，forward 沿兽头方向，side 沿肩轴，高度单独投影。
export function project(dir: Point, forward: number, side: number, height: number) {
  return {
    x: dir.x * forward + dir.y * side,
    y: (dir.y * forward - dir.x * side) * 0.38 - height,
  };
}

export class ShardfangMotion {
  private angle = Math.PI / 2;
  private stride = 0;
  private pace = 0;
  private lastTime: number;
  private last: Point;

  constructor(at: Point, time: number, private readonly seed: number) {
    this.last = { ...at };
    this.lastTime = time;
  }

  sample(time: number, at: Point, stage: Stage, elapsed: number, aim: Point, duration = 1) {
    const dt = Math.max(0, time - this.lastTime);
    const x = at.x - this.last.x, y = at.y - this.last.y;
    this.last = { ...at };
    this.lastTime = time;
    const walking = stage === "hunt" || stage === "idle";
    const distance = walking ? Math.hypot(x, y) : 0;
    const direction = walking ? { x, y } : aim;
    if (stage !== "stun" && (!walking || distance > 0.15)) {
      const delta = Math.atan2(direction.y, direction.x) - this.angle;
      const limit = walking || stage === "windup" ? dt * 0.024 : Math.PI;
      this.angle += Math.max(-limit, Math.min(limit, Math.atan2(Math.sin(delta), Math.cos(delta))));
    }
    const dir = { x: Math.cos(this.angle), y: Math.sin(this.angle) };
    const speed = Math.min(1, distance * 1000 / Math.max(dt, 1) / gardenMonsters.s.speed);
    this.pace += (speed - this.pace) * (1 - Math.exp(-dt / 60));
    this.stride += Math.min(distance, dt * 0.16) * Math.PI * 2 / 51;
    const step = this.stride + this.seed;
    const breath = Math.sin(time / 270 + this.seed);
    const leap = stage === "lunge" ? Math.min(1, elapsed / Math.max(1, duration)) : 0;
    const landing = stage === "recover" ? smooth(elapsed / 100) * (1 - smooth((elapsed - 100) / 350)) : 0;
    const push = stage === "lunge" ? smooth(leap / 0.23) : 0;
    const charge = stage === "windup" ? smooth(elapsed / (gardenMonsters.s.windupMs * 0.88))
      : stage === "lunge" ? 1 - push : 0;
    const reach = stage === "lunge" ? push * (1 - 0.68 * smooth((leap - 0.65) / 0.35))
      : stage === "recover" ? 0.32 * (1 - smooth(elapsed / 145)) : 0;
    const air = Math.sin(Math.PI * leap);
    const crouch = charge + landing + (stage === "stun" ? 0.72 : 0);
    const pace = this.pace * (1 - crouch);
    const height = 29 + breath * 1.25 + pace * 2.8 * Math.cos(step * 2) - 9 * crouch + 6 * air;
    const shift = -6 * charge + 3 * landing;
    return { dir, height, shift, step, pace, breath, reach, air, charge, landing, crouch };
  }
}

export type BeastPose = ReturnType<ShardfangMotion["sample"]>;

export function paw(p: BeastPose, front: number, side: number) {
  const cycle = p.step + (front * side < 0 ? Math.PI : 0);
  const swing = Math.sin(cycle);
  const stride = Math.cos(cycle) * p.pace * 11;
  const lift = Math.max(0, swing) * p.pace * 9 + p.air * (front > 0 ? 7 : 9);
  // 近侧掌先探出，远侧略收，侧视时两对脚不会完全重合。
  const lead = -side * p.dir.x;
  const length = front * (21 + lead * 3 + p.reach * (front > 0 ? 17 : 13) + 3 * p.landing) - p.charge * 2;
  return project(p.dir, length - stride, side * (18 + 3 * p.crouch), 6 + lift);
}
