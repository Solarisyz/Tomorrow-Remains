import { describe, expect, it, vi } from "vitest";
import { CombatController } from "../src/combat/CombatController";
import { DamageResolver } from "../src/combat/DamageResolver";
import { roof, skyRay as cfg } from "../src/config/skyRay";
import { ActionButtons, initialFacing } from "../src/core/inputState";
import { SkyRay } from "../src/enemies/SkyRay";
import { along, constrain, distance, floorPoint, polar, rotation, safeInWave, spacing } from "../src/levels/Rooftop";
import { initial } from "../src/player/PlayerStats";
import { RunState } from "../src/upgrades/RunState";
import { ExpeditionRun } from "../src/upgrades/ExpeditionRun";

const { wing, rush, fan, turn, pillar, tide } = cfg;
const thresholdHit = {amount: cfg.hp * (1-cfg.threshold)};
const hit = () => vi.fn();
const near = {x: 602, y: 263};

describe("巡空鳐的选招和命中", () => {
  it.each([[-30,1],[30,-1]])("正面横向偏移 %i 时先抬对应晶翼，单段不能接掠击", (dx, side) => {
    const ray = new SkyRay(() => 0.75);
    const hurt = hit();
    const p = { x: roof.ray.x+dx, y: near.y };
    ray.update(cfg.grace, p, hurt);
    expect([ray.action, ray.side]).toEqual(["lift", side]);
    ray.update(wing.lift, p, hurt);
    expect(ray.action).toBe("wingWarn");
    expect(hurt).not.toHaveBeenCalled();
    ray.update(wing.warning, p, hurt);
    for (let i=0; i<10; i++) ray.update(0.02,p,hurt);
    expect(ray.action).toBe("rest");
    expect(hurt).toHaveBeenCalledTimes(1);
  });

  it.each([[-38,1],[38,-1]])("两段反向且分别结算，随后才有近战追击，偏移 %i", (dx, first) => {
    const ray = new SkyRay(() => 0);
    const p = { x: roof.ray.x+dx, y: near.y };
    const hurt = hit();
    ray.update(cfg.grace,p,hurt);
    expect(ray.side).toBe(first);
    ray.update(wing.lift,p,hurt);
    ray.update(wing.warning,p,hurt);
    ray.update(wing.active,p,hurt);
    expect([ray.action,ray.side]).toEqual(["lift",-first]);
    ray.update(wing.secondLift,p,hurt);
    ray.update(wing.secondWarning,p,hurt);
    ray.update(wing.active,p,hurt);
    expect(ray.action).toBe("brace");
    expect(hurt).toHaveBeenCalledTimes(2);
    const end = ray.endpoint;
    ray.update(rush.windup,roof.center,hurt);
    for (let i=0; i<20; i++) ray.update(0.05,p,hurt);
    expect(hurt).toHaveBeenCalledTimes(3);
    expect(ray.position).toEqual(end);
    expect(polar(end).r).toBeLessThanOrEqual(roof.bossEdge);
  });

  it("远距离掠击锁线，二阶段加速", () => {
    for (const phase of [0,1] as const) {
      const ray = new SkyRay(() => 0);
      ray.phase = phase;
      const hurt = hit();
      ray.update(cfg.grace,roof.player,hurt);
      expect(ray.action).toBe("brace");
      ray.update(rush.windup,near,hurt);
      ray.update(0.05,near,hurt);
      expect(ray.position.x).toBeCloseTo(roof.ray.x);
      expect(ray.position.y-roof.ray.y).toBeCloseTo(rush.speed[phase]*0.05);
    }
    expect(rush.speed[1]).toBeGreaterThan(rush.speed[0]);
    expect(wing.radius[1]).toBeGreaterThan(wing.radius[0]);
  });

  it("远处先收后放，整轮晶羽只命中一次", () => {
    const ray = new SkyRay(() => 0.9);
    const hurt = hit();
    ray.update(cfg.grace,roof.player,hurt);
    expect(ray.action).toBe("fold");
    ray.update(fan.windup,roof.player,hurt);
    expect(ray.action).toBe("open");
    expect(ray.feathers).toHaveLength(0);
    ray.update(fan.open,roof.player,hurt);
    expect(ray.feathers).toHaveLength(fan.count[0]);
    ray.update(0.02,roof.ray,hurt);
    expect(hurt).toHaveBeenCalledTimes(1);
    expect(fan.arc[1]).toBeGreaterThan(fan.arc[0]);
  });

  it("同一位置在一阶段横扫外，二阶段横扫内", () => {
    for (const phase of [0, 1] as const) {
      for (const [angleOffset, radius] of [[0.95, 125], [0, 173]]) {
        const ray = new SkyRay(() => 0.75);
        ray.phase = phase;
        const hurt = hit();
        ray.update(cfg.grace, near, hurt);
        ray.update(wing.lift, near, hurt);
        const angle = ray.sweepCenter + angleOffset;
        const edge = { x: ray.position.x + Math.cos(angle) * radius, y: ray.position.y + Math.sin(angle) * radius };
        ray.update(wing.warning, edge, hurt);
        ray.update(wing.active, edge, hurt);
        expect(hurt).toHaveBeenCalledTimes(phase);
      }
    }
  });

  it.each([
    { name: "横扫", random: 0, at: { x: 710, y: 125 }, start: "lift" },
    { name: "掠击", random: 0, at: { x: 920, y: 165 }, start: "brace" },
    { name: "扇射", random: 0.9, at: { x: 920, y: 165 }, start: "fold" },
  ])("$name 对背后的玩家先转向，转完后留出独立空档", ({ random, at, start }) => {
    const ray = new SkyRay(() => random);
    const hurt = hit();
    ray.update(cfg.grace, at, hurt);
    expect(ray.action).toBe("turn");
    expect(ray.heading).toBeCloseTo(Math.PI / 2);
    ray.update(turn.duration / 2, at, hurt);
    expect(ray.heading).toBeLessThan(Math.PI / 2);
    ray.update(turn.duration / 2, at, hurt);
    expect(ray.action).toBe("settle");
    expect(ray.heading).toBeCloseTo(Math.atan2(at.y - ray.position.y, at.x - ray.position.x));
    ray.update(turn.settle - 0.01, at, hurt);
    expect(ray.action).toBe("settle");
    ray.update(0.011, at, hurt);
    expect(ray.action).toBe(start);
    expect(hurt).not.toHaveBeenCalled();
    expect(ray.feathers).toHaveLength(0);
  });

  it.each([
    { beats: [wing.lift, wing.warning], random: 0, player: near, action: "wingWarn" },
    { beats: [rush.windup], random: 0, player: roof.player, action: "brace" },
    { beats: [fan.windup, fan.open], random: 0.9, player: roof.player, action: "open" },
  ])("在 $action 时绕到背后也会取消原本的出手", ({ beats, random, player, action }) => {
    const ray = new SkyRay(() => random);
    const hurt = hit();
    ray.update(cfg.grace, player, hurt);
    for (const beat of beats.slice(0, -1)) ray.update(beat, player, hurt);
    expect(ray.action).toBe(action);
    const behind = { x: ray.position.x - Math.cos(ray.heading) * 45, y: ray.position.y - Math.sin(ray.heading) * 45 };
    ray.update(beats[beats.length - 1], behind, hurt);
    expect(ray.action).toBe("turn");
    expect(hurt).not.toHaveBeenCalled();
    expect(ray.feathers).toHaveLength(0);
  });

  it.each([
    { roll: 0, repeated: "brace", next: "fold" },
    { roll: 0.95, repeated: "fold", next: "brace" },
  ])("连续三次 $repeated 后强制换成 $next", ({ roll, repeated, next }) => {
    const ray = new SkyRay(() => roll);
    const hurt = hit();
    let rest: number = cfg.grace;
    for (let i = 0; i <= cfg.skillRepeatLimit; i++) {
      // 每轮提供同一段可用的掠击路线，让随机数始终偏好同一技能。
      ray.position = roof.ray;
      ray.heading = Math.PI / 2;
      ray.update(rest, roof.player, hurt);
      expect(ray.action).toBe(i === cfg.skillRepeatLimit ? next : repeated);
      if (i === cfg.skillRepeatLimit) break;
      if (repeated === "brace") {
        ray.update(rush.windup, roof.player, hurt);
        expect(ray.action).toBe("rush");
        ray.update(ray.duration, roof.player, hurt);
        rest = rush.recovery;
      } else {
        ray.update(fan.windup, roof.player, hurt);
        ray.update(fan.open, roof.player, hurt);
        rest = fan.recovery;
      }
    }
  });

  it("普通长剑可在归心时命中躯干，同一段的多个采样点只扣一次血", () => {
    const ray = new SkyRay();
    ray.takeDamage(thresholdHit);
    const controls = new ActionButtons();
    const hero = new CombatController(undefined, new RunState(), new DamageResolver(() => 1));
    controls.set("attack",true);
    const at = {x:roof.ray.x, y:roof.ray.y+100};
    const before = ray.health.current;
    for (let i=0;i<6;i++) hero.update(0.04,{buttons:controls.sample(),move:{x:0,y:0},aim:initialFacing,
      pointerWorld:null},at,ray.targets());
    expect(before-ray.health.current).toBe(initial.atk);
  });
});

describe("二阶段掠击余火", () => {
  const offLane = { x: roof.ray.x + rush.fire.radius + 2, y: roof.ray.y + 120 };

  function beginRush(phase: 0 | 1, hurt: ReturnType<typeof hit>) {
    const ray = new SkyRay(() => 0);
    ray.phase = phase;
    ray.update(cfg.grace, roof.player, hurt);
    expect(ray.action).toBe("brace");
    expect(ray.burningTrails).toEqual([]);
    ray.update(rush.windup, roof.player, hurt);
    expect(ray.action).toBe("rush");
    expect(ray.burningTrails).toEqual([]);
    return ray;
  }

  it("一阶段不留下火带，二阶段只点燃已经掠过的地面", () => {
    for (const phase of [0, 1] as const) {
      const hurt = hit();
      const ray = beginRush(phase, hurt);
      // 前方的玩家尚未进入掠击或余火范围。
      ray.update(0.08, roof.player, hurt);
      expect(hurt).not.toHaveBeenCalled();
      expect(ray.burningTrails).toHaveLength(phase);
      if (phase) {
        expect(ray.burningTrails[0].tail).toEqual(roof.ray);
        expect(ray.burningTrails[0].head).toEqual(ray.position);
        expect(ray.burningTrails[0].end).toBeCloseTo(rush.speed[1] * 0.08);
      }
    }
  });

  it("火带留在地面、出界不灼伤，并按点燃顺序消失", () => {
    const hurt = hit();
    const ray = beginRush(1, hurt);
    const travel = ray.duration;
    ray.update(travel, offLane, hurt);
    expect(ray.action).toBe("rest");
    expect(hurt).not.toHaveBeenCalledWith(rush.fire.damage, "ray-burn", expect.anything());
    hurt.mockClear();

    const { origin, heading, end } = ray.burningTrails[0];
    const midpoint = along(origin, heading, end / 2);
    ray.update(0.1, midpoint, hurt);
    expect(hurt).toHaveBeenCalledWith(rush.fire.damage, "ray-burn", midpoint);
    ray.update(rush.fire.lifetime - travel, offLane, hurt);
    expect(ray.burningTrails[0].start).toBeCloseTo(rush.speed[1] * 0.1);
    hurt.mockClear();
    ray.update(0.01, origin, hurt);
    expect(hurt).not.toHaveBeenCalledWith(rush.fire.damage, "ray-burn", expect.anything());
    ray.update(0.01, midpoint, hurt);
    expect(hurt).toHaveBeenCalledWith(rush.fire.damage, "ray-burn", midpoint);
    ray.update(travel, offLane, hurt);
    expect(ray.burningTrails).toEqual([]);
  });

  it("两条火带重叠时每次更新只提交一次灼伤", () => {
    const hurt = hit();
    const ray = beginRush(1, hurt);
    ray.update(ray.duration, offLane, hurt);
    ray.heading = -Math.PI / 2;
    ray.update(rush.recovery, roof.ray, hurt);
    ray.update(rush.windup, roof.ray, hurt);
    hurt.mockClear();

    const player = { x: ray.position.x, y: ray.position.y - 48 };
    ray.update(0.1, player, hurt);
    expect(ray.burningTrails).toHaveLength(2);
    for (const { tail, head } of ray.burningTrails) {
      expect(Math.min(tail.y, head.y)).toBeLessThan(player.y);
      expect(Math.max(tail.y, head.y)).toBeGreaterThan(player.y);
    }
    expect(hurt.mock.calls.filter(([, source]) => source === "ray-burn")).toHaveLength(1);
  });

  it("快慢帧率产生同一条火带，击败后清除", () => {
    for (const dt of [1 / 30, 1 / 120]) {
      const hurt = hit();
      const ray = beginRush(1, hurt);
      for (let i = 0; i < 0.3 / dt; i++) ray.update(dt, offLane, hurt);
      expect(ray.burningTrails[0].end).toBeCloseTo(rush.speed[1] * 0.3);
      ray.takeDamage({ amount: cfg.hp });
      expect(ray.burningTrails).toEqual([]);
    }
  });
});

describe("归心、落光和潮汐", () => {
  it("到达阈值打断现有弹幕，途中无碰撞伤害，仅光柱无敌，潮汐可被击杀", () => {
    const ray = new SkyRay(() => 0.9);
    const hurt = hit();
    for (const dt of [cfg.grace,fan.windup,fan.open]) ray.update(dt,roof.player,hurt);
    ray.takeDamage({amount:thresholdHit.amount-1});
    expect(ray.phase).toBe(0);
    ray.takeDamage({amount:1});
    expect(ray.feathers).toHaveLength(0);
    expect(ray.action).toBe("return");
    ray.update(0.1,near,hurt);
    expect(distance(ray.position, roof.ray)).toBeCloseTo(pillar.speed*0.1);
    expect(pillar.speed).toBeGreaterThan(cfg.swim);
    expect(pillar.speed).toBeLessThan(rush.speed[0]);
    expect(ray.takeDamage({amount:5}).applied).toBe(5);
    ray.update(pillar.delay-0.1,roof.center,hurt);
    expect(ray.position).toEqual(roof.center);
    expect(ray.immune).toBe(true);
    expect(ray.targets()).toHaveLength(0);
    expect(ray.takeDamage({amount:cfg.hp}).applied).toBe(0);
    ray.update(pillar.duration/2,near,hurt);
    expect(ray.gold).toBeCloseTo(0.5);
    ray.update(pillar.duration/2,near,hurt);
    expect(ray.action).toBe("warn");
    expect(ray.gold).toBe(1);
    expect(ray.takeDamage({amount:cfg.hp}).defeated).toBe(true);
    ray.update(5,near,hurt);
    expect(hurt).not.toHaveBeenCalled();
  });

  it("每波单次结算，结束后不会重复转阶段", () => {
    const ray = new SkyRay();
    const hurt = hit();
    ray.takeDamage(thresholdHit);
    ray.update(pillar.delay,near,hurt);
    ray.update(pillar.duration,near,hurt);
    for (const wave of tide.waves) {
      ray.update(wave.warning,roof.center,hurt);
      ray.update(tide.flash,roof.center,hurt);
    }
    expect(hurt).toHaveBeenCalledTimes(4);
    ray.takeDamage({amount:2});
    expect(ray.action).toBe("rest");
  });

  it("中心向南震开，内圈屏障与外沿投影可逆", () => {
    expect(pillar.landing).toBeGreaterThan(roof.middle);
    expect(pillar.landing).toBeLessThan(roof.third);
    expect(constrain(roof.center,roof.inner)).toEqual(floorPoint(roof.inner,Math.PI/2));
    for (let i=0;i<48;i++) {
      const a = 2*Math.PI*i/48;
      expect(polar(constrain(floorPoint(12,a),roof.inner)).r).toBeCloseTo(roof.inner);
      expect(polar(constrain(floorPoint(569,a))).r).toBeCloseTo(roof.edge);
    }
  });

  it("每波只保留四瓣，正向与斜向交替，瓣间仍有危险区", () => {
    expect(tide.petals).toBe(4);
    tide.waves.forEach(({ inner, outer, halfAngle }, wave) => {
      const radius = (inner + outer) / 2;
      for (let i = 0; i < tide.petals; i++) {
        const center = rotation(wave) + i * spacing;
        for (const sign of [-1, 1]) {
          expect(safeInWave(floorPoint(radius, center + sign * (halfAngle - 0.01)), wave)).toBe(true);
          expect(safeInWave(floorPoint(radius, center + sign * (halfAngle + 0.01)), wave)).toBe(false);
        }
        expect(safeInWave(floorPoint(radius, center + spacing / 2), wave)).toBe(false);
      }
    });
  });

  it("四瓣逐波错位，基础步速可从任意上一瓣边缘到达下一瓣中心", () => {
    const travel = (a: number,b: number) => Math.max(a,b)+(Math.SQRT2-1)*Math.min(a,b);
    tide.waves.forEach(({inner,outer,halfAngle,warning},i) => {
      if (i<2) expect(inner).toBeGreaterThan(roof.inner);
      const prev = tide.waves[i-1];
      if (prev) {
        expect(outer).toBeLessThan(prev.outer);
        expect(halfAngle + prev.halfAngle).toBeLessThan(spacing / 2);
      }
      let longest = 0;
      for (let k=0;k<128;k++) {
        const angle = k*2*Math.PI/128;
        const target = rotation(i) + Math.round((angle-rotation(i))/spacing)*spacing;
        const next = floorPoint((inner+outer)/2,target);
        expect(safeInWave(next,i)).toBe(true);
        if (prev) expect(safeInWave(floorPoint((prev.inner+prev.outer)/2,target),i-1)).toBe(false);
        for (const r of prev ? [prev.inner+0.001,prev.outer-0.001] : [roof.inner,roof.edge]) {
          const p = floorPoint(r,angle);
          if (prev && !safeInWave(p,i-1)) continue;
          longest = Math.max(longest,travel(Math.abs(next.x-p.x),Math.abs(next.y-p.y)));
        }
      }
      expect(longest / initial.speed).toBeLessThan(warning - 0.12);
    });
  });

  it("重试独立保留登顶时的血量、技能与临时状态", () => {
    const checkpoint = new ExpeditionRun("stable", () => 0);
    expect(checkpoint.choose(checkpoint.offerId, { id: checkpoint.choices[0] })).toBe(true);
    checkpoint.slots[1] = { id: "dash", level: 3, mutation: "a", charges: 1, remaining: 7, total: 8 };
    checkpoint.hp.takeDamage({amount:13});
    checkpoint.stats.set("boost",{normal:0.25},{},3);
    checkpoint.slots[1]!.remaining = 7;
    checkpoint.shield = 11;
    checkpoint.shieldRemaining = 2;
    const trial = checkpoint.startBossAttempt();
    trial.hp.takeDamage({amount:500});
    trial.stats.advance(4);
    trial.slots[1]!.remaining = 0;
    trial.shield = 0;
    const again = checkpoint.startBossAttempt();
    expect(again.hp.state).toEqual(checkpoint.hp.state);
    expect(again.ranks).toEqual(checkpoint.ranks);
    expect(Object.values(again.ranks).reduce((sum, rank) => sum + rank, 0)).toBe(1);
    expect(again.slots[1]).toEqual({ id: "dash", level: 3, mutation: "a", charges: 1, remaining: 7, total: 8 });
    expect([again.stats.remaining("boost"), again.shield, again.shieldRemaining]).toEqual([3, 11, 2]);
  });
});
