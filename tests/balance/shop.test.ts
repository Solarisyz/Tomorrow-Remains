import { expect, it } from "vitest";
import { ExpeditionRun, gardenRewards, schoolRewards } from "../../src/upgrades/ExpeditionRun";
import { isPath, isSkill, type Reward } from "../../src/upgrades/RunState";
import { affinity, paths, type Path } from "../../src/config/resonance";
import { goods, coins, type Good } from "../../src/config/build";

// A-86：两店商品上架、可购、实际购买、有效治疗与溢出、离店余额与金币账本。
// 默认小样本，设 VITE_BALANCE_N=1000 输出可汇总的 SHOP 行。

const goodsList = Object.keys(goods) as Good[];
const shopNames = ["首店", "稳定区"] as const;
type ShopName = typeof shopNames[number];
const scenarios = ["主修", "双槽", "受伤刷新"] as const;
type Scenario = typeof scenarios[number];

interface ShopLog {
  visits: number;
  shelves: Record<string, number>;
  buyable: Record<string, number>;
  bought: Record<string, number>;
  healActual: number;
  healOverflow: number;
  leaveGold: number[];
}

function emptyLog(): ShopLog {
  return {
    visits: 0,
    shelves: Object.fromEntries(goodsList.map(g => [g, 0])),
    buyable: Object.fromEntries(goodsList.map(g => [g, 0])),
    bought: Object.fromEntries(goodsList.map(g => [g, 0])),
    healActual: 0,
    healOverflow: 0,
    leaveGold: [],
  };
}

function check(ok: boolean) {
  if (!ok) throw Error("非法交易或阶段");
}

function healOf(item: "small" | "large") {
  return item === "small" ? goods.small[2].heal : goods.large[2].heal;
}

function simulate(seed: number, path: Path, scenario: Scenario) {
  let state = seed;
  const r = new ExpeditionRun("garden", () =>
    ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296));
  const strategy = scenario === "双槽" ? "双槽" : "主修";
  const main = r.choices.find(id => affinity[id] === path)!;
  const mutation = seed % 2 ? "a" : "b";
  check(r.choose(r.offerId, { id: main }));
  const primary = () => r.slots[0]!;
  const shops: Record<ShopName, ShopLog> = { 首店: emptyLog(), 稳定区: emptyLog() };
  // 期初 0；仅计入正式流程实际调用：五次基础收入与所选金币卡，其他收入 0。
  const ledger = { base: 0, goldCard: 0, other: 0, shopping: 0, refresh: 0 };
  let balance = 0;

  function priority(id: Reward) {
    if (id === main) return 2;
    if (isSkill(id) && !r.slots[1]) return strategy === "双槽" ? 1 : 3;
    if (id === "gold") return 4;
    if (isPath(id)) return 5;
    if (!isSkill(id)) return 6;
    return id === r.slots[1]?.id ? 7 : 8;
  }

  function visit(label: ShopName) {
    const log = shops[label];
    log.visits++;
    check(r.openRestShop());
    const visitStart = r.gold;
    let visitShopping = 0, visitRefresh = 0;
    const shelfSeen = new Set<Good>();
    const buyableSeen = new Set<Good>();
    const snapshotShelf = () => { for (const g of r.stock) shelfSeen.add(g); };
    const snapshotBuyable = () => { for (const g of goodsList) if (r.available(g)) buyableSeen.add(g); };
    snapshotShelf();
    snapshotBuyable();

    function spend(item: Good, field: "shopping" | "refresh") {
      const price = goods[item][1];
      if (field === "shopping") { ledger.shopping += price; visitShopping += price; }
      else { ledger.refresh += price; visitRefresh += price; }
      balance -= price;
      check(balance === r.gold);
    }

    function healRound() {
      if (scenario !== "受伤刷新") return;
      for (;;) {
        const { current, max } = r.hp.state;
        const missing = max - current;
        if (missing <= 0) break;
        const small = r.available("small"), large = r.available("large");
        // 先选溢出更小的可用修复剂：缺失不低于大修复量且可购则大修复，否则小修复，再退大修复。
        const item: "small" | "large" | undefined =
          large && missing >= healOf("large") ? "large"
            : small ? "small"
              : large ? "large" : undefined;
        if (!item) break;
        const before = r.hp.state.current;
        check(r.buy(r.offerId, item));
        const after = r.hp.state.current;
        log.healActual += after - before;
        log.healOverflow += healOf(item) - (after - before);
        log.bought[item]++;
        spend(item, "shopping");
        snapshotBuyable();
      }
    }

    function buildRound() {
      for (;;) {
        snapshotBuyable();
        const full = primary().level === 3;
        const chip = !full && r.available("chip");
        const ticket = r.available("ticket");
        const fill = strategy === "双槽" && !r.slots[1] && ticket;
        const target = fill ? r.choices.find(x => x !== main) : main;
        const item: Good = !fill && chip ? "chip" : "ticket";
        if (!target || !r.available(item) || !r.choices.includes(target)) break;
        check(r.buy(r.offerId, item, { id: target, mutation: !fill && full ? mutation : undefined }));
        log.bought[item]++;
        spend(item, "shopping");
      }
    }

    healRound();
    buildRound();
    healRound();
    if (scenario === "受伤刷新" && r.gold >= coins.refresh) {
      const offer = r.offerId;
      check(r.refresh(offer));
      ledger.refresh += coins.refresh; visitRefresh += coins.refresh; balance -= coins.refresh;
      check(balance === r.gold);
      check(!r.refresh(offer)); // 同一报价重复刷新只扣一次
      snapshotShelf();
      healRound();
      buildRound();
      healRound();
    }
    snapshotBuyable();
    for (const g of shelfSeen) log.shelves[g]++;
    for (const g of buyableSeen) log.buyable[g]++;
    check(r.gold === visitStart - visitShopping - visitRefresh);
    log.leaveGold.push(r.gold);
    check(r.closeShop(r.offerId));
    check(!r.closeShop(r.offerId));
  }

  for (const stage of [...gardenRewards, schoolRewards.corridor, schoolRewards.lab]) {
    check(r.clear(stage));
    ledger.base += coins.clear;
    balance += coins.clear;
    check(balance === r.gold);
    const id = [...r.rewards].sort((a, b) => priority(a) - priority(b))[0];
    const branch = r.slots.some(s => s?.id === id && s.level === 3);
    check(r.choose(r.offerId, isSkill(id) ? { id, slot: 1, mutation: branch ? mutation : undefined } : id));
    if (id === "gold") {
      ledger.goldCard += coins.reward;
      balance += coins.reward;
      check(balance === r.gold);
    }
    if (stage === gardenRewards.at(-1) || stage === schoolRewards.lab) {
      if (scenario === "受伤刷新") {
        const { current, max } = r.hp.state;
        const amount = Math.min(50, Math.max(0, current - 20));
        if (amount > 0) r.hp.takeDamage({ amount });
      }
      visit(stage === gardenRewards.at(-1) ? "首店" : "稳定区");
    }
  }
  // 期初 + 基础收入 + 所选金币卡 + 实际其他收入 − 购物 − 刷新 = 期末
  check(ledger.base + ledger.goldCard + ledger.other - ledger.shopping - ledger.refresh === r.gold);
  check(balance === r.gold);
  check(r.phase === "boss");
  const boss = r.startBossAttempt();
  check(boss.gold === r.gold);
  return { shops, gold: r.gold, ledger };
}

function merge(into: ShopLog, from: ShopLog) {
  into.visits += from.visits;
  into.healActual += from.healActual;
  into.healOverflow += from.healOverflow;
  into.leaveGold.push(...from.leaveGold);
  for (const g of goodsList) {
    into.shelves[g] += from.shelves[g];
    into.buyable[g] += from.buyable[g];
    into.bought[g] += from.bought[g];
  }
}

const size = Number(import.meta.env.VITE_BALANCE_N ?? 12);
for (const scenario of scenarios) for (const path of paths) {
  it(scenario + " " + path, { timeout: 120000 }, () => {
    const total: Record<ShopName, ShopLog> = { 首店: emptyLog(), 稳定区: emptyLog() };
    for (let seed = 1; seed <= size; seed++) {
      try {
        const { shops } = simulate(seed, path, scenario);
        for (const name of shopNames) merge(total[name], shops[name]);
      } catch (cause) {
        throw Error("seed=" + seed, { cause });
      }
    }
    for (const name of shopNames) expect(total[name].visits).toBe(size);
    if (size >= 1000) console.log("SHOP " + JSON.stringify({ scenario, path, size, shops: total }));
  });
}
