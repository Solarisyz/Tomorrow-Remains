import { describe, expect, it, vi } from "vitest";
import { CombatController } from "../../src/combat/CombatController";
import { DamageResolver, type Hit } from "../../src/combat/DamageResolver";
import type { CombatTarget } from "../../src/combat/CombatTypes";
import { Health } from "../../src/core/Health";
import { ActionButtons } from "../../src/core/inputState";
import type { InputSnapshot, Point } from "../../src/core/contracts";
import { RunState } from "../../src/upgrades/RunState";
import { skills, skillIds, type Level, type Mutation, type Skill } from "../../src/config/build";
import type { Ranks } from "../../src/config/resonance";

// A-87：八个技能 × 三级成长与两个突变分支，共 40 组。全部走真实
// CombatController / SkillController / DamageResolver 路径，固定步长 1/60 秒。

const DT = 1 / 60;
const AIM: Point = { x: 1, y: 0 };
const STILL: Point = { x: 0, y: 0 };
const REACTIONS = new Set(["quake", "aftercut", "starlight"]);
type Round = "closed" | "sequence";
type Variant = { level: Level; mutation?: Mutation };
type Count = 1 | 3;
type Mode = "cast" | "sustain";

const variants: Variant[] = [
  { level: 1 },
  { level: 2 },
  { level: 3 },
  { level: 3, mutation: "a" },
  { level: 3, mutation: "b" },
];
const label = (variant: Variant) => `Lv.${variant.level}${variant.mutation ? variant.mutation.toUpperCase() : ""}`;
const castFrames = 150;
const sustainFrames = 3600;

function critRoll(round: Round) {
  if (round === "closed") return () => 0.99;
  let state = 20261227;
  return () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296);
}

class BalanceRun extends RunState {
  constructor(ranks?: Ranks) {
    super(() => 0);
    if (ranks) this.setRanks(ranks);
  }
}

interface Totals {
  casts: number;
  applied: number;
  skill: number;
  normal: number;
  reaction: number;
  absorbed: number;
  healed: number;
  coverage: number;
}
function emptyTotals(): Totals {
  return { casts: 0, applied: 0, skill: 0, normal: 0, reaction: 0, absorbed: 0, healed: 0, coverage: 0 };
}
function tally(hits: readonly Hit[], totals: Totals) {
  for (const h of hits) {
    totals.applied += h.applied;
    if (REACTIONS.has(h.sourceId)) totals.reaction += h.applied;
    else if (h.kind === "normal") totals.normal += h.applied;
    else if (h.kind === "skill") totals.skill += h.applied;
  }
}
function countCasts(c: CombatController) {
  let casts = 0;
  const start = c.skills.start.bind(c.skills);
  c.skills.start = (index, origin, aim) => {
    const ok = start(index, origin, aim);
    if (ok) casts++;
    return ok;
  };
  return () => casts;
}
function dummy(id: string, x: number, y = 0, hp = 1_000_000) {
  const pool = new Health(hp);
  return {
    id,
    position: { x, y },
    get health() {
      return pool.state;
    },
    takeDamage: pool.takeDamage.bind(pool),
  } satisfies CombatTarget;
}

function targetsFor(id: Skill, count: Count) {
  const one = (x: number, y = 0) => [dummy("t0", x, y)];
  const list = (pts: [number, number][]) => pts.map(([x, y], i) => dummy("t" + i, x, y));
  switch (id) {
    case "dash":
      return count === 1 ? one(100) : list([[60, 0], [100, 0], [140, 0]]);
    case "spin":
      return count === 1 ? one(60) : list([[60, 0], [0, 70], [-90, 0]]);
    case "wave":
      return count === 1
        ? one(180)
        : [dummy("t0", 180, 0), dummy("t1", 180 * Math.cos(Math.PI / 6), -180 * Math.sin(Math.PI / 6)),
            dummy("t2", 180 * Math.cos(Math.PI / 6), 180 * Math.sin(Math.PI / 6))];
    case "boost":
      return count === 1 ? one(100) : list([[60, 0], [100, 0], [140, 0]]);
    case "shield":
      return count === 1 ? one(100) : list([[100, 0], [0, 100], [-100, 0]]);
    case "gravity":
      return count === 1 ? one(155) : list([[155, 0], [120, 0], [190, 0]]);
    case "counter":
      return count === 1 ? one(100) : list([[100, 0], [0, 100], [-100, 0]]);
    case "thunder":
      return count === 1 ? one(185) : list([[185, 0], [120, 0], [250, 0]]);
  }
}

interface Setup {
  id: Skill;
  variant: Variant;
  round: Round;
  ranks?: Ranks;
  continuous?: boolean;
  hpBonus?: number;
  wound?: number;
}
function setup(opts: Setup) {
  const run = new BalanceRun(opts.ranks);
  if (opts.hpBonus) {
    run.stats.set("bulk", { hp: opts.hpBonus });
    run.hp.resize(run.stats.value.hp, run.stats.value.hp);
  }
  run.slots[0] = { id: opts.id, level: opts.variant.level, mutation: opts.variant.mutation, total: 0, remaining: 0 };
  const hits: Hit[] = [];
  const c = new CombatController(undefined, run, new DamageResolver(critRoll(opts.round), h => hits.push(h)), opts.continuous ?? false);
  if (opts.wound) run.hp.takeDamage({ amount: opts.wound });
  return { run, c, hits };
}
function input(aim: Point, buttons: ActionButtons): InputSnapshot {
  return { move: STILL, aim, buttons: buttons.sample(), pointerWorld: null };
}

// 瞬影突进、回旋斩、月牙剑气、重力领域、雷霆落刃：固定原点的施放循环。
// 突进按 CombatView 的顺序，在每帧更新后把 skills.movement.velocity 应用到原点。
function measureSkill(opts: { id: Skill; variant: Variant; round: Round; ranks?: Ranks; targets: Count; mode: Mode }): Totals {
  const { run, c, hits } = setup({ id: opts.id, variant: opts.variant, round: opts.round, ranks: opts.ranks });
  const targets = targetsFor(opts.id, opts.targets);
  const origin = { x: 0, y: 0 };
  const buttons = new ActionButtons();
  const casts = countCasts(c);
  const totals = emptyTotals();
  const frames = opts.mode === "cast" ? castFrames : sustainFrames;
  for (let f = 0; f < frames; f++) {
    buttons.reset();
    if (!c.skills.cast && c.skills.canUse(0)) {
      origin.x = 0;
      origin.y = 0;
      buttons.set("skill1", true);
    }
    c.update(DT, input(AIM, buttons), origin, targets);
    const motion = c.skills.movement;
    if (motion?.velocity) {
      origin.x += motion.velocity.x * DT;
      origin.y += motion.velocity.y * DT;
    }
    if (run.stats.remaining("boost") > 0) totals.coverage++;
  }
  totals.casts = casts();
  tally(hits, totals);
  return totals;
}

// 能量护盾：固定受击序列为每 0.5 秒 4 点（首击 0.25 秒），先受 20 点伤以观察有效回血。
// 单次施放用最大生命 100；60 秒持续用固定额外生命 +400（最大 500）承载全程受击。
function measureShield(opts: { variant: Variant; round: Round; ranks?: Ranks; targets: Count; mode: Mode }): Totals {
  const sustain = opts.mode === "sustain";
  const { run, c, hits } = setup({
    id: "shield", variant: opts.variant, round: opts.round, ranks: opts.ranks,
    hpBonus: sustain ? 400 : 0, wound: 20,
  });
  const targets = targetsFor("shield", opts.targets);
  const origin = { x: 0, y: 0 };
  const buttons = new ActionButtons();
  const casts = countCasts(c);
  const totals = emptyTotals();
  const frames = sustain ? sustainFrames : 400;
  for (let f = 0; f < frames; f++) {
    buttons.reset();
    if (!c.skills.cast && c.skills.canUse(0)) buttons.set("skill1", true);
    const before = run.hp.state.current;
    c.update(DT, input(AIM, buttons), origin, targets);
    const mid = run.hp.state.current;
    if (mid > before) totals.healed += mid - before;
    if (f >= 14 && (f - 14) % 30 === 0) {
      const taken = c.receiveDamage(4, "fixed-hit", origin);
      totals.absorbed += taken?.absorbed ?? 0;
    }
  }
  totals.casts = casts();
  tally(hits, totals);
  return totals;
}

// 超载模式：同一套长按普攻输入，与同长度的无超载基准对照，记录增量输出与覆盖帧数。
const baselineCache = new Map<string, Totals>();
function baselineAttack(round: Round, targets: Count, frames: number): Totals {
  const key = [round, targets, frames].join("/");
  const cached = baselineCache.get(key);
  if (cached) return cached;
  const run = new RunState(() => 0);
  const hits: Hit[] = [];
  const c = new CombatController(undefined, run, new DamageResolver(critRoll(round), h => hits.push(h)), true);
  const list = targetsFor("boost", targets);
  const origin = { x: 0, y: 0 };
  const buttons = new ActionButtons();
  for (let f = 0; f < frames; f++) {
    if (f === 1) buttons.set("attack", true);
    c.update(DT, input(AIM, buttons), origin, list);
  }
  const totals = emptyTotals();
  tally(hits, totals);
  baselineCache.set(key, totals);
  return totals;
}
function measureBoost(opts: { variant: Variant; round: Round; ranks?: Ranks; targets: Count; mode: Mode }): Totals {
  const spec = skills.boost;
  const windowSeconds = spec.seconds[opts.variant.level - 1] + (opts.variant.mutation === "a" ? spec.extend : 0);
  const frames = opts.mode === "cast" ? Math.round(windowSeconds * 60) : sustainFrames;
  const { run, c, hits } = setup({ id: "boost", variant: opts.variant, round: opts.round, ranks: opts.ranks, continuous: true });
  const list = targetsFor("boost", opts.targets);
  const origin = { x: 0, y: 0 };
  const buttons = new ActionButtons();
  buttons.set("attack", true);
  const casts = countCasts(c);
  const totals = emptyTotals();
  for (let f = 0; f < frames; f++) {
    if (!c.skills.cast && c.skills.canUse(0)) buttons.set("skill1", true);
    else buttons.set("skill1", false);
    c.update(DT, input(AIM, buttons), origin, list);
    if (run.stats.remaining("boost") > 0) totals.coverage++;
  }
  totals.casts = casts();
  tally(hits, totals);
  const base = baselineAttack(opts.round, opts.targets, frames);
  return {
    ...totals,
    applied: totals.applied - base.applied,
    normal: totals.normal - base.normal,
    reaction: totals.reaction - base.reaction,
    skill: totals.skill,
  };
}

// 精准反击：单次施放成功格挡一次；持续测试固定每 2 秒来一次敌方攻击，
// 在攻击前 0.30 秒内进入格挡姿态，攻击落下时调用 evadeContact 走真实判定。
function measureCounter(opts: { variant: Variant; round: Round; ranks?: Ranks; targets: Count; mode: Mode }): Totals {
  const { run, c, hits } = setup({ id: "counter", variant: opts.variant, round: opts.round, ranks: opts.ranks, wound: 20 });
  const list = targetsFor("counter", opts.targets);
  const origin = { x: 0, y: 0 };
  const buttons = new ActionButtons();
  const casts = countCasts(c);
  const totals = emptyTotals();
  const frames = opts.mode === "cast" ? 90 : sustainFrames + 60;
  for (let f = 0; f < frames; f++) {
    buttons.reset();
    const t = (f + 1) * DT;
    if (opts.mode === "cast") {
      if (!c.skills.cast && c.skills.canUse(0)) buttons.set("skill1", true);
    } else {
      const next = 2 * Math.ceil(t / 2 - 1e-9);
      const inWindow = next <= 60 && t >= next - 0.30 + 1e-6 && t <= next - 0.08 + 1e-6;
      if (inWindow && !c.skills.cast && c.skills.canUse(0)) buttons.set("skill1", true);
    }
    const before = run.hp.state.current;
    c.update(DT, input(AIM, buttons), origin, list);
    if (opts.mode === "cast") {
      if (t >= 0.08 && t <= 0.12 && c.skills.cast?.id === "counter") c.evadeContact(origin);
    } else if (t >= 2 - 1e-6 && t <= 60 + 1e-6 && Math.abs(t / 2 - Math.round(t / 2)) < 1e-6) {
      c.evadeContact(origin);
    }
    const after = run.hp.state.current;
    if (after > before) totals.healed += after - before;
  }
  totals.casts = casts();
  tally(hits, totals);
  return totals;
}

interface Metrics {
  casts: number;
  applied: number;
  skill: number;
  normal: number;
  reaction: number;
  absorbed: number;
  healed: number;
  coverage: number;
}
const metric = (t: Totals): Metrics => ({
  casts: t.casts, applied: t.applied, skill: t.skill, normal: t.normal,
  reaction: t.reaction, absorbed: t.absorbed, healed: t.healed, coverage: t.coverage,
});

function measure(id: Skill, variant: Variant, round: Round, targets: Count, mode: Mode, ranks?: Ranks): Metrics {
  switch (id) {
    case "boost":
      return metric(measureBoost({ variant, round, ranks, targets, mode }));
    case "shield":
      return metric(measureShield({ variant, round, ranks, targets, mode }));
    case "counter":
      return metric(measureCounter({ variant, round, ranks, targets, mode }));
    default:
      return metric(measureSkill({ id, variant, round, ranks, targets, mode }));
  }
}

interface Row {
  skill: Skill;
  variant: Variant;
  single: Metrics;
  single3: Metrics;
  sustain: Metrics;
  sustain3: Metrics;
}
function row(id: Skill, variant: Variant, round: Round, targetsRanks?: Ranks): Row {
  return {
    skill: id,
    variant,
    single: measure(id, variant, round, 1, "cast", targetsRanks),
    single3: measure(id, variant, round, 3, "cast", targetsRanks),
    sustain: measure(id, variant, round, 1, "sustain", targetsRanks),
    sustain3: measure(id, variant, round, 3, "sustain", targetsRanks),
  };
}

function table(rows: Row[]) {
  return rows.map(r => ({
    技能: r.skill,
    组: label(r.variant),
    单靶单次: r.single.applied,
    "三靶单次": r.single3.applied,
    单靶施放: r.single.casts,
    "三靶施放": r.single3.casts,
    "单靶60s": r.sustain.applied,
    "三靶60s": r.sustain3.applied,
    持续施放: r.sustain.casts,
    "单靶DPS": Math.round((r.sustain.applied / 60) * 10) / 10,
    "三靶DPS": Math.round((r.sustain3.applied / 60) * 10) / 10,
    吸收: r.single.absorbed,
    治疗: r.single.healed,
    覆盖: Math.round((r.sustain.coverage / sustainFrames) * 1000) / 10,
  }));
}

const rowsClosed: Row[] = [];
const rowsSequence: Row[] = [];
for (const id of skillIds) {
  for (const variant of variants) {
    rowsClosed.push(row(id, variant, "closed"));
    rowsSequence.push(row(id, variant, "sequence"));
  }
}
const REPORT = import.meta.env.VITE_SKILL_DUMP === "1";

describe("A-87 技能 40 组基线", () => {
  it("输出 40 组前后对照表", { timeout: 120000 }, () => {
    if (REPORT) {
      console.log("=== 关闭随机暴击（保留必暴） ===");
      console.table(table(rowsClosed));
      console.log("=== 固定暴击序列 ===");
      console.table(table(rowsSequence));
    }
    expect(rowsClosed).toHaveLength(40);
  });

  it("测试编写中：占位", () => {
    expect(variants.length).toBe(5);
  });
});
