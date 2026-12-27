import { roof } from "../config/skyRay";
import type { Point } from "../core/contracts";
import { distance } from "../levels/Rooftop";
import type { SkyRay } from "./SkyRay";

type State = Pick<SkyRay, "action" | "time" | "progress" | "elapsed" | "side" | "position" | "heading" | "gold">;
const pi = Math.PI;
export function smooth(v: number) {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
}

function shortest(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

// 从抬起的一侧向前方横切。光刃与翼腕共用出力曲线，末段留给随动和卸力。
export const sweepTravel = (p: number) => smooth(p / 0.84);

function target(b: State, turnStart: number) {
  const { action, progress: p, side, time } = b;
  const cut = action === "sweep" ? sweepTravel(p) : 0;
  const raise = action === "lift" ? smooth(p) : action === "wingWarn" ? 1 : action === "sweep" ? 1 - cut : 0;
  const twist = action === "turn" ? -Math.sin(b.heading - turnStart) * Math.sin(pi * p) : 0;
  const fold = action === "fold" ? smooth(p / 0.9) : action === "open" ? 1 - smooth(p) : 0;
  const returning = action === "return";
  const travel = returning ? smooth(distance(b.position, roof.center) / 140) : 0;
  const glide = action === "brace" ? smooth(p) : action === "rush" ? 1
    : returning ? 0.66 * travel : action === "swim" ? 0.3 * Math.sin(pi * p) : 0;
  const crest = action === "open" ? smooth(p) : action === "warn" ? smooth(p)
    : action === "shock" ? 1 - smooth(p) : action === "pillar" ? Math.sin(pi * p) : 0;
  const heave = Math.sin(time * 3.2);
  const press = action === "brace" ? smooth(p) : action === "rush" ? 1 : 0;
  const bank = twist + side * (0.55 * raise - 0.82 * cut);
  return {
    heading: returning ? pi / 2 + shortest(b.heading - pi / 2) * travel : b.heading,
    bank,
    lift: -side * raise,
    sweep: -side * cut,
    fold, glide, crest,
    height: 32 + 4 * heave + 7 * raise - 17 * cut - 19 * press + 8 * fold + 6 * crest,
    stride: action === "brace" ? -10 * press : action === "rush" ? -10 + 15 * smooth(b.elapsed / 0.09)
      : 11 * cut - 4 * raise - 7 * fold - (action === "open" ? 9 * crest : 0),
  };
}

type Motion = ReturnType<typeof target>;
export type RayPose = Motion & { time: number; gold: number };
export type RayFrame = { pose: RayPose; center: Point; rotation: number };

// 只在动作交接时记录姿态，恢复过程按动作秒数采样，不依赖刷新率。
export class SkyRayMotion {
  private previous?: RayPose;
  private source?: Motion;
  private action?: State["action"];
  private turnStart = 0;
  private blend = 0;

  sample(b: State, impact = 0): RayFrame {
    const a = b.action;
    if (a !== this.action) {
      this.source = this.previous;
      this.turnStart = b.heading;
      this.blend = a === "rest" ? (this.action === "rush" ? 0.34 : 0.24)
        : a === "return" || a === "swim" || a === "turn" || a === "brace" || a === "fold" ? 0.16
        : a === "lift" ? 0.125 : 0;
      this.action = a;
    }
    const m = target(b, this.turnStart);
    if (this.source && b.elapsed < this.blend) {
      const weight = 1 - smooth(b.elapsed / this.blend);
      for (const key of Object.keys(m) as (keyof Motion)[]) {
        const delta = this.source[key] - m[key];
        m[key] += weight * (key === "heading" ? shortest(delta) : delta);
      }
    }
    const pose = { ...m, time: b.time, gold: 1 - (1 - b.gold) ** 2 };
    this.previous = pose;
    const rotation = m.heading - pi / 2 + m.bank * 0.28;
    return {
      pose, rotation,
      center: {
        x: b.position.x + Math.cos(m.heading) * m.stride,
        y: Math.max(58, b.position.y - m.height + Math.sin(m.heading) * m.stride + impact * 4),
      },
    };
  }
}

// 画面局部 +Y 朝头部。腕部领先翼尖，转弯时内翼收紧，外翼伸展。
export function wingJoints(p: RayPose, side: number) {
  const raise = Math.max(0, side * p.lift);
  const cut = Math.max(0, side * p.sweep);
  const bank = p.bank * side;
  const beat = p.time * 3.2;
  const free = (1 - raise) * (1 - p.glide) * (1 - p.fold) * (1 - cut);
  // 出力时走满弧线，卸力时更贴近躯干，避免沿来路反挥。
  const extension = Math.sin(pi * cut) * (raise + cut);
  const tip = 131 + 55*extension - 66*p.fold - 41*p.glide - 58*raise - 47*cut + 13*p.crest - 9*bank;
  const y = -32 + 19*Math.sin(beat - 1.1)*free - 95*raise + 137*cut - 61*p.glide
    - 58*p.fold + 16*bank - 14*p.crest;
  const wrist = 79 + 19*extension - 27*p.fold - 19*raise - 8*p.glide - 10*bank;
  const bend = 0.35*y + 12*extension + 7 + 9*Math.sin(beat + 0.22)*free - 22*raise + 10*cut;
  return { raise, cut, tip, y, wrist, bend };
}

export function wingTip(frame: RayFrame, side: number): Point {
  const { tip, y } = wingJoints(frame.pose, side);
  const { center, rotation } = frame;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return { x: center.x + side * tip * cos - y * sin, y: center.y + side * tip * sin + y * cos };
}
