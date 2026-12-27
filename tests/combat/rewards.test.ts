import { expect, it } from "vitest";
import { attributes, coins, skillIds } from "../../src/config/build";
import { paths } from "../../src/config/resonance";
import { RunState } from "../../src/upgrades/RunState";

function opening() {
  const rolls: number[] = [];
  const run = new RunState(() => rolls.shift() ?? 0);
  run.choose(run.offerId, { id: "dash" });
  return { run, rolls };
}

it("首抽类别按 30/30/22/18 加权，类内每个条目等宽", () => {
  const counts = new Map<string, number>();
  for (let i = 0; i < 100; i++) {
    const { run, rolls } = opening();
    rolls.push((i + 0.5) / 100, 0);
    run.clear(1);
    const first = run.rewards[0];
    counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  expect(Object.fromEntries(counts)).toEqual({ gold: 30, atk: 30, dash: 22, blade: 18 });
  for (const [roll, entries] of [[0.5, Object.keys(attributes)], [0.8, skillIds], [0.95, paths]] as const) {
    entries.forEach((id, i) => {
      const { run, rolls } = opening();
      rolls.push(roll, (i + 0.5) / entries.length);
      run.clear(1);
      expect(run.rewards[0]).toBe(id);
    });
  }
});

it.each([0.5, 0.8, 0.95])("同类可出三张不同卡，未出现的金币不能领取 %f", roll => {
  const { run, rolls } = opening();
  rolls.push(roll, 0, roll, 0, roll, 0);
  run.clear(1);
  const items = roll === 0.5 ? Object.keys(attributes) : roll === 0.8 ? skillIds : paths;
  expect(run.rewards).toEqual(items.slice(0, 3));
  expect(run.choose(run.offerId, "gold")).toBe(false);
  expect(run.gold).toBe(coins.clear);
});

it("金币抽空后重新分配权重，领取一张就推进且不另赠共鸣", () => {
  const { run, rolls } = opening();
  rolls.push(0, 0, 0.54, 0, 0.99, 0);
  run.clear(1);
  expect(run.rewards).toEqual(["gold", "dash", "blade"]);
  const token = run.offerId;
  expect(run.choose(token, "gold")).toBe(true);
  expect(run.choose(token, "blade")).toBe(false);
  expect(run.phase).toBe("battle");
  expect(run.stage).toBe(2);
  expect(run.gold).toBe(coins.clear + coins.reward);
  expect(run.ranks.blade).toBe(0);
  expect(run.stock).toEqual([]);
});

it("满值属性和已突变技能退出候选", () => {
  const { run, rolls } = opening();
  Object.assign(run.slots[0]!, { level: 3, mutation: "a" });
  run.stats.set("test", { cdr: 1 });
  rolls.push(0.8, 0, 0.5, 0.999, 0.95, 0);
  run.clear(1);
  expect(run.rewards).toEqual(["spin", "critical", "blade"]);
});

it("开局共鸣保留，同一路线升满后不再进入下一批卡", () => {
  const rolls: number[] = [];
  const run = new RunState(() => rolls.shift() ?? 0, true);
  run.choose(run.offerId, { id: run.choices[0] });
  expect(run.ranks.blade).toBe(1);
  for (let stage = 1; stage <= 4; stage++) {
    rolls.push(0.99, 0, 0.99, 0, 0.99, 0);
    run.clear(stage);
    if (stage < 4) expect(run.choose(run.offerId, "blade")).toBe(true);
    else {
      expect(run.rewards).toEqual(["star", "shade", "dash"]);
      expect(run.choose(run.offerId, "blade")).toBe(false);
      expect(run.choose(run.offerId, "star")).toBe(true);
    }
  }
  expect(run.phase).toBe("boss");
  expect(run.ranks).toEqual({ blade: 4, star: 1, shade: 0 });
});
