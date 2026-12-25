import { gardenIdle, gardenMonsters, type GardenMonsterKind } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import type { GardenActivityArea } from "../levels/GardenNavigation";
import type { GardenMovement } from "../levels/GardenBattlefield";

type IdlePlan =
  | { kind: "rest"; until: number }
  | { kind: "pace" | "roam" | "return"; points: Point[]; speed: number; index: number; until: number; holdUntil: number };

const arrival = 3;
const distance = (from: Point, to: Point): number => Math.hypot(from.x - to.x, from.y - to.y);

export class GardenIdleMotion {
  private readonly profile: typeof gardenIdle.profile[GardenMonsterKind];
  private readonly area: GardenActivityArea;
  private readonly speed: number;
  private plan: IdlePlan;

  constructor(kind: GardenMonsterKind, home: Point, time: number, private readonly random = Math.random) {
    this.profile = gardenIdle.profile[kind];
    this.area = { center: home, radius: this.profile.radius };
    this.speed = gardenMonsters[kind].speed * this.profile.speedRatio * this.between([0.87, 1.12]);
    this.plan = { kind: "rest", until: time + this.between(gardenIdle.initialWaitMs) };
  }

  resume(time: number): void {
    this.plan = { kind: "rest", until: time + this.between(gardenIdle.settleMs) };
  }

  update(time: number, from: Point, navigation: GardenMovement, isFree: (point: Point) => boolean) {
    const previous = this.plan;
    if (time >= previous.until) {
      if (previous.kind !== "rest") {
        this.resume(time);
        return;
      }
      this.plan = this.choose(time, from, navigation, isFree);
    }
    const plan = this.plan;
    if (plan.kind === "rest" || time < plan.holdUntil) return;
    while (plan.index < plan.points.length && distance(from, plan.points[plan.index]) <= arrival) {
      plan.index++;
      if (plan.kind === "pace" && plan.index < plan.points.length) {
        plan.holdUntil = time + this.between(gardenIdle.turnPauseMs);
        return;
      }
    }
    const target = plan.points[plan.index];
    if (target) {
      const next = plan.points[plan.index + 1];
      const arrives = !next || plan.kind === "pace";
      const speed = arrives ? Math.min(plan.speed, distance(from, target) * 5) : plan.speed;
      return { target, speed };
    }
    this.resume(time);
  }

  private choose(time: number, from: Point, navigation: GardenMovement, isFree: (point: Point) => boolean): IdlePlan {
    const home = this.area.center;
    if (distance(from, home) > this.area.radius) {
      const points = navigation.route(from, home);
      if (points) return this.motion("return", time, from, points, this.speed * 1.45);
    } else {
      const { restChance, paceChance } = this.profile;
      const sample = this.random();
      if (sample >= restChance) {
        const pacing = sample < restChance + paceChance;
        const points = pacing ? this.pace(from, navigation, isFree) : this.roam(from, navigation, isFree);
        if (points) return this.motion(pacing ? "pace" : "roam", time, from, points, this.speed * (pacing ? 0.82 : 1));
      }
    }
    return { kind: "rest", until: time + this.between(this.profile.restMs) };
  }

  private pace(from: Point, navigation: GardenMovement, isFree: (point: Point) => boolean): Point[] | undefined {
    const first = this.random() < 0.5 ? -1 : 1;
    const points: Point[] = [];
    for (const side of [first, -first]) {
      const step = this.between(gardenIdle.paceStep);
      for (const length of [step, step * 0.58]) {
        const next = { x: from.x + side * length, y: from.y };
        if (distance(next, this.area.center) <= this.area.radius && isFree(next) && navigation.canTravel(from, next)) {
          points.push(next);
          break;
        }
      }
    }
    if (points.length === 1) points.push(from);
    if (points.length) return points;
  }

  private roam(from: Point, navigation: GardenMovement, isFree: (point: Point) => boolean): Point[] | undefined {
    const { center, radius } = this.area;
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = this.random() * Math.PI * 2;
      const step = this.between([radius * 0.38, radius * 0.93]);
      const next = { x: center.x + Math.cos(angle) * step, y: center.y + Math.sin(angle) * step };
      if (distance(from, next) < 24 || !isFree(next)) continue;
      const route = navigation.route(from, next, this.area);
      if (route) return route;
    }
  }

  private motion(
    kind: "pace" | "roam" | "return", time: number, from: Point, points: Point[], speed: number,
  ): IdlePlan {
    const length = points.reduce((sum, point, index) => sum + distance(index ? points[index - 1] : from, point), 0);
    return { kind, points, speed, index: 0, until: time + length / speed * 1000 + 2200, holdUntil: time };
  }

  private between([min, max]: readonly [number, number]): number {
    return min + this.random() * (max - min);
  }
}
