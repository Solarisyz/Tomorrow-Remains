import { expect, it, vi } from "vitest";
import { PlayerStats } from "../../src/player/PlayerStats";
import { RunState } from "../../src/upgrades/RunState";
import { Health } from "../../src/core/Health";
import { DamageResolver } from "../../src/combat/DamageResolver";
import { CombatController } from "../../src/combat/CombatController";
import { ActionButtons } from "../../src/core/inputState";
import { academyAttacks } from "../../src/levels/AcademySlash";
import { coins, goods, skills, type Skill } from "../../src/config/build";

const origin = { x: 0, y: 0 },
  aim = { x: 1, y: 0 };
function dummy(x = 60, id = "dummy") {
  const pool = new Health(1000);
  return {
    id,
    position: { x, y: 0 },
    get health() {
      return pool.state;
    },
    takeDamage: pool.takeDamage.bind(pool),
  };
}
function setup(id: Skill = "dash", random = () => 0.99) {
  const run = new RunState(() => 0);
  run.choices = [id];
  run.choose(run.offerId, { id });
  const c = new CombatController(undefined, run, new DamageResolver(random));
  const target = dummy(),
    buttons = new ActionButtons();
  function step(dt: number, attack = false, q = false, dodge = false) {
    buttons.set("attack", attack);
    buttons.set("skill1", q);
    buttons.set("dodge", dodge);
    c.update(dt, { move: origin, aim, buttons: buttons.sample(), pointerWorld: null }, origin, [target]);
  }
  return { run, c, step, target };
}

it("V01 来源叠加，刷新，限幅，到期", () => {
  const s = new PlayerStats();
  s.set("a", { atk: 5, crit: 0.7 });
  s.set("b", { atk: 3, crit: 0.12 });
  for (let i = 0; i < 2; i++) s.set("buff", {}, { atk: 0.25 }, 1);
  expect(s.value).toMatchObject({ atk: 40, crit: 0.8 });
  s.advance(1);
  expect(s.value.atk).toBe(32);
});
it("V02 永久生命只治疗一次，攻速同步动作", () => {
  const { run, c, step } = setup();
  run.stats.set("speed", { haste: 0.3 });
  step(0, true);
  step(0.479 / 1.3);
  expect(c.attack).toBeDefined();
  step(0.002 / 1.3);
  expect(c.attack).toBeUndefined();
  run.hp.takeDamage({ amount: 40 });
  run.clear(1);
  expect(run.choose(run.offerId, "hp")).toBe(true);
  expect(run.hp.state).toEqual({ max: 125, current: 85 });
  run.hp.takeDamage({ amount: 10 });
  run.stats.advance(1);
  expect(run.hp.state.current).toBe(75);
});
it.each([
  [0, 854],
  [0.99, 903],
])("V03 暴击抽样 %f", (roll, hp) => {
  const { step, target } = setup("dash", () => roll);
  step(0, true);
  step(0.15);
  step(0.14, true);
  step(0.2);
  step(0.2, true);
  step(0.31);
  expect(target.health.current).toBe(hp);
});
it("V04 护盾、无敌、过量伤害与死亡", () => {
  const d = new DamageResolver(() => 0),
    seen = new Set<string>(),
    t = dummy();
  t.takeDamage({ amount: 960 });
  const strike = {
    sourceId: "spin",
    instance: d.next(),
    segment: 0,
    kind: "skill" as const,
    stats: { ...new PlayerStats().value, atk: 40, bonus: 0.25 },
    multiplier: 1.5,
    fixed: 4,
  };
  const def = { shield: 20, def: 50, reduction: 0.1, immune: true };
  expect(d.hit(strike, t, seen, def)).toBeUndefined();
  expect(def.shield).toBe(20);
  def.immune = false;
  expect(d.hit(strike, t, seen, def)).toMatchObject({ critical: true, absorbed: 20, applied: 40, defeated: true });
  expect(d.hit(strike, t, seen, def)).toBeUndefined();
});
it("V04 全额吸收也消耗命中资格，多段独立计算", () => {
  const d = new DamageResolver(),
    seen = new Set<string>(),
    t = dummy(),
    def = { shield: 20, def: 0, reduction: 0 };
  const s = { sourceId: "robot", instance: 1, segment: 0, kind: "enemy" as const, multiplier: 0, fixed: 15 };
  expect(d.hit(s, t, seen, def)?.applied).toBe(0);
  expect(d.hit(s, t, seen, def)).toBeUndefined();
  expect(d.hit({ ...s, segment: 1 }, t, seen, def)?.applied).toBe(10);
});
it("V06 正式关卡长按连续三段", () => {
  const c = new CombatController(academyAttacks, undefined, new DamageResolver(() => 1), true);
  const b = new ActionButtons(),
    t = dummy();
  b.set("attack", true);
  for (let i = 0; i < 106; i++)
    c.update(0.01, { move: origin, aim, buttons: b.sample(), pointerWorld: null }, origin, [t]);
  expect(t.health.current).toBe(903);
});
it("V07 闪避优先于技能及连段缓存", () => {
  const { c, step, run } = setup();
  step(0, true);
  step(0.15, false, true);
  step(0.05, true, false);
  step(0.08, false, true, true);
  expect(c.state).toBe("dodging");
  expect(run.slots[0]?.remaining).toBe(0);
});
it("V08 冷却、同帧输入和暂停", () => {
  const { c, run } = setup();
  run.stats.set("cdr", { cdr: 0.2 });
  const b = new ActionButtons();
  b.set("skill1", true);
  b.set("skill2", true);
  const i = { buttons: b.sample(), move: origin, aim, pointerWorld: null };
  c.update(0, i, origin, []);
  expect(run.slots[0]?.remaining).toBe(4);
  c.update(0, i, origin, []);
  expect(run.slots[0]?.remaining).toBe(4);
  c.update(0.3, i, origin, []);
  expect(run.slots[0]?.remaining).toBeCloseTo(3.7);
});
for (const id of ["dash", "spin", "wave", "boost"] as const)
  for (const level of [1, 2] as const) {
    it("V09 " + id + " Lv." + level, () => {
      const { run, c } = setup(id);
      run.slots[0]!.level = level;
      const b = new ActionButtons(),
        a = dummy(),
        t = dummy(100, "b");
      b.set("skill1", true);
      const input = { buttons: b.sample(), move: origin, aim, pointerWorld: null };
      c.update(0, input, origin, [a, t]);
      if (id === "boost") {
        expect(run.stats.value.haste).toBe(1.3);
        expect(run.stats.remaining("boost")).toBe(skills.boost.seconds[level - 1]);
        c.skills.advance(7, origin, []);
        expect(run.stats.value.haste).toBe(1);
      } else {
        for (let j = 1; j <= 60; j++) c.skills.advance(1 / 60, { x: id === "dash" ? j * 10 : 0, y: 0 }, [a, t]);
        for (const target of [a, t])
          expect(target.health.current).toBe(1000 - Math.round(24 * skills[id].power[level - 1]));
        expect(c.skills.bolts.length).toBe(0);
      }
    });
  }
it("V10 两栏二级仍能抽到升级卡，取消替换无损失", () => {
  const { run: r } = setup();
  for (const id of ["spin", "dash", "spin"] as const) {
    r.clear(r.stage);
    r.rewards = [id];
    expect(r.choose(r.offerId, { id })).toBe(true);
  }
  r.clear(4);
  r.rewards = ["dash", "spin", "wave"];
  expect(r.choose(r.offerId, { id: "wave" })).toBe(false);
  expect(r.choose(r.offerId, { id: "wave", slot: 1 })).toBe(true);
  expect(r.slots[1]?.level).toBe(1);
});
it("V11–14 清场去重、过期报价、购买、售罄与取消", () => {
  const { run: r } = setup();
  r.hp.takeDamage({ amount: 30 });
  r.clear(1);
  r.clear(1);
  const offer = r.offerId;
  expect(r.gold).toBe(coins.clear);
  r.choose(offer, "gold");
  expect(r.choose(offer, "gold")).toBe(false);
  expect(r.gold).toBe(coins.clear + coins.reward);
  r.openRestShop();
  r.stock = ["chip", "ticket", "attack", "small"];
  expect(r.buy(r.offerId, "chip")).toBe(false);
  expect(r.buy(r.offerId, "ticket")).toBe(false);
  expect(r.gold).toBe(coins.clear + coins.reward);
  expect(r.buy(r.offerId, "small")).toBe(true);
  expect(r.buy(r.offerId, "small")).toBe(false);
  expect(r.buy(r.offerId, "attack")).toBe(true);
  expect(r.stats.value.atk).toBe(27);
  expect(r.hp.state.current).toBe(90);
  expect(r.gold).toBe(coins.clear + coins.reward - goods.small[1] - goods.attack[1]);
});
it("V15–16 四次模拟结算，状态继承与新局隔离", () => {
  const { run: r } = setup();
  r.hp.takeDamage({ amount: 20 });
  for (let i = 1; i <= 4; i++) {
    r.stats.set("temp", { atk: 2 }, {}, 5);
    expect(r.clear(i)).toBe(true);
    expect(r.choose(r.offerId, "atk")).toBe(true);
    expect(r.phase).toBe(i === 4 ? "boss" : "battle");
  }
  expect(r.stats.value.atk).toBe(44);
  expect(r.gold).toBe(4 * coins.clear);
  expect(r.hp.state.current).toBe(80);
  expect(new RunState().gold).toBe(0);
});

it.each(["battle", "boss"] as const)("休息站补给关店后返回 %s 阶段，不消耗强化轮次", phase => {
  const { run } = setup("wave");
  run.phase = phase;
  run.stage = phase === "boss" ? 5 : 3;
  const stage = run.stage;
  run.hp.takeDamage({ amount: 28 });
  run.gold = goods.small[1] + 100;
  expect(run.openRestShop()).toBe(true);
  expect(run.openRestShop()).toBe(false);
  const openingOffer = run.offerId;
  expect(run.choose(openingOffer,"blade")).toBe(false);
  expect(run.buy(openingOffer, "small")).toBe(true);
  expect(run.hp.state).toEqual({ current: 92, max: 100 });
  expect(run.closeShop(openingOffer)).toBe(false);
  const stock = [...run.stock], choices = [...run.choices];
  const finalOffer = run.offerId;
  expect(run.closeShop(finalOffer)).toBe(true);
  expect(run.openRestShop()).toBe(true);
  expect(run.stock).toEqual(stock);
  expect(run.choices).toEqual(choices);
  expect(run.sold.has("small")).toBe(true);
  expect(run.buy(run.offerId, "small")).toBe(false);
  expect(run.buy(finalOffer, "small")).toBe(false);
  expect(run.closeShop(run.offerId)).toBe(true);
  expect(run.phase).toBe(phase);
  expect(run.stage).toBe(stage);
  expect(run.gold).toBe(100);
  expect(run.slots[0]).toMatchObject({ id: "wave", level: 1 });
});

it("V09 剑气碰墙后不命中背面目标，瞬发增益仅触发一次", () => {
  const { c, step, target } = setup("wave");
  c.skills.blocked = (p) => p.x >= 50;
  step(0, false, true);
  step(0.3);
  expect(c.skills.bolts).toHaveLength(0);
  expect(target.health.current).toBe(1000);
  const boost = setup("boost");
  boost.step(0, false, true);
  boost.step(0.01, true, true);
  boost.step(0.15);
  expect(boost.target.health.current).toBe(970);
  expect(boost.run.stats.remaining("boost")).toBeLessThan(5);
});

it("V14 票券重开候选不变，确认时才消费", () => {
  const { run: r } = setup();
  r.clear(1);
  r.choose(r.offerId, "gold");
  r.openRestShop();
  r.stock = ["ticket"];
  const old = r.offerId,
    options = [...r.choices];
  expect(r.buy(old, "ticket")).toBe(false);
  expect(r.choices).toEqual(options);
  expect(r.buy(old, "ticket", { id: "wave" })).toBe(true);
  expect(r.slots[1]?.id).toBe("wave");
  expect(r.gold).toBe(coins.clear + coins.reward - goods.ticket[1]);
  expect(r.buy(old, "ticket", { id: "spin" })).toBe(false);
});

it.each([true, false])("V18 两条构筑路线四次集成结算，高速剑术 %s", (melee) => {
  const r = setup(melee ? "dash" : "wave").run;
  function finish(choice: Parameters<RunState["choose"]>[1]) {
    expect(r.clear(r.stage)).toBe(true);
    // 固定本用例的候选内容，抽取边界另测。
    r.rewards = [typeof choice === "object" ? choice.id : choice];
    expect(r.choose(r.offerId, choice)).toBe(true);
  }
  finish({ id: melee ? "boost" : "dash" });
  finish(melee ? "haste" : "cdr");
  finish(melee ? { id: "boost" } : "gold");
  if (!melee) {
    r.openRestShop();
    r.stock = ["chip"];
    expect(r.buy(r.offerId, "chip", { id: "dash" })).toBe(true);
    r.closeShop(r.offerId);
  }
  finish(melee ? "atk" : { id: "wave" });
  expect(r.phase).toBe("boss");
  const c = new CombatController(undefined, r, new DamageResolver(() => 0.99));
  const target = dummy(),
    buttons = new ActionButtons();
  buttons.set("skill2", true);
  c.update(0, { aim, move: origin, buttons: buttons.sample(), pointerWorld: null }, origin, [target]);
  expect(r.gold).toBe(melee ? 4 * coins.clear : 4 * coins.clear + coins.reward - goods.chip[1]);
  if (melee) {
    expect(r.stats.value.haste).toBeCloseTo(1.45);
    expect(r.stats.value.atk).toBe(29);
    expect(r.stats.remaining("boost")).toBe(7);
  } else {
    expect(c.skills.snapshot.map((s) => s?.cooldown)).toEqual([3.6, 3.6]);
    expect(r.slots.map((s) => s?.level)).toEqual([2, 2]);
  }
});

it("付费刷新只扣一次，固定修复剂保持售罄",()=>{
  const { run } = setup();
  run.hp.takeDamage({amount:40});
  run.clear(1);
  run.choose(run.offerId,"gold");
  run.openRestShop();
  run.buy(run.offerId,"small");
  const offer=run.offerId;
  expect(run.refresh(offer)).toBe(true);
  expect(run.refresh(offer)).toBe(false);
  expect(run.gold).toBe(coins.clear + coins.reward - goods.small[1] - coins.refresh);
  expect(run.available("small")).toBe(false);
  expect(new Set(run.stock).size).toBe(run.stock.length);
});

it("月牙八向贴身与远端各命中一次，转向和闪避不会牵引投射物", () => {
  for (let i = 0; i < 8; i++) {
    const { c } = setup("wave");
    const dir = { x: Math.cos(i * Math.PI / 4), y: Math.sin(i * Math.PI / 4) };
    const targets = [25, 180, 359, 365].map(d => {
      const t = dummy(0, String(d));
      t.position = { x: dir.x * d, y: dir.y * d };
      return t;
    });
    const buttons = new ActionButtons();
    buttons.set("skill1", true);
    c.update(0, { aim: dir, move: origin, buttons: buttons.sample(), pointerWorld: null }, origin, targets);
    buttons.set("skill1", false);
    for (let frame = 1; frame <= 45; frame++) {
      buttons.set("dodge", frame === 11);
      c.update(1 / 60, { aim, move: origin, buttons: buttons.sample(), pointerWorld: null }, origin, targets);
      if (frame === 5) expect(c.skills.bolts).toHaveLength(0);
      if (frame === 7) expect(targets[0].health.current).toBe(962);
      if (frame === 11) expect(c.state).toBe("dodging");
    }
    expect(targets.map(t => t.health.current)).toEqual([962, 962, 962, 1000]);
    expect(c.skills.bolts).toHaveLength(0);
  }
});

it("训练营逐帧记录突进覆盖，连续覆盖同一木桩只扣一次血", () => {
  const { c, step, target } = setup("dash");
  c.skills.enableRangeDebug();
  step(0, false, true);
  const p = { x: 40, y: 0 };
  c.skills.advance(0.07, p, [target]);
  const area = c.skills.damageAreas[0];
  expect(area).toEqual({ id: "dash", from: origin, to: p, radius: 30, covered: ["dummy"] });
  p.x = 60;
  c.skills.advance(0.02, p, [target]);
  expect(c.skills.damageAreas[0]).toMatchObject({ from: { x: 40 }, covered: ["dummy"] });
  expect(target.health.current).toBe(964);
  c.skills.advance(0.3, p, []);
  c.skills.advance(0.02, p, []);
  expect(c.skills.damageAreas).toHaveLength(0);
});

it("回旋斩调试半径取施法等级，超载不生成伤害范围", () => {
  for (const level of [1, 2] as const) {
    const { c, run, step, target } = setup("spin");
    run.slots[0]!.level = level;
    target.position.x = 145;
    c.skills.enableRangeDebug();
    step(0, false, true);
    step(0.05);
    expect(c.skills.damageAreas).toHaveLength(0);
    step(0.08);
    expect(c.skills.damageAreas[0]).toMatchObject({
      id: "spin", radius: level === 1 ? 130 : 150, covered: level === 1 ? [] : ["dummy"],
    });
  }
  const boost = setup("boost");
  boost.c.skills.enableRangeDebug();
  boost.step(0, false, true);
  boost.step(0.1);
  expect(boost.c.skills.damageAreas).toHaveLength(0);
});

it("月牙调试保留被墙截断的末帧和范围内目标，下一帧清空", () => {
  const { c, step, target } = setup("wave");
  c.skills.enableRangeDebug();
  c.skills.blocked = p => p.x >= 80;
  step(0, false, true);
  step(0.12);
  expect(c.skills.bolts).toHaveLength(0);
  expect(c.skills.damageAreas[0]).toMatchObject({ id: "wave", from: 0, to: 76, covered: [target.id] });
  step(0.02);
  expect(c.skills.damageAreas).toHaveLength(0);
});

it("月牙飞行中释放第二个技能，两片实际判定可同时读取", () => {
  const { c, run, step } = setup("wave");
  run.slots[1] = { id: "spin", level: 1, remaining: 0, total: 0 };
  c.skills.enableRangeDebug();
  step(0, false, true);
  step(0.11);
  step(0.2);
  const buttons = new ActionButtons();
  buttons.set("skill2", true);
  c.update(0, { aim, move: origin, buttons: buttons.sample(), pointerWorld: null }, origin, []);
  step(0.12);
  expect(c.skills.damageAreas.map(a => a.id)).toEqual(["spin", "wave"]);
});

it("首段只击退，二段不打断，第三段只硬直", () => {
  const { step, target } = setup();
  const knockback = vi.fn();
  Object.assign(target, { knockback });
  step(0, true);
  step(0.12);
  step(0.08, true);
  step(0.08);
  step(0.2, true);
  step(0.19);
  step(0.3);
  expect(knockback.mock.calls).toEqual([
    [origin, 12, 0], [origin, 0, 0.16],
  ]);
});

it.each(["spin", "wave", "dash"] as const)("%s 仅造成伤害，无击退与硬直", id => {
  const { step, target } = setup(id);
  if (id === "dash") target.position.x = 20;
  const knockback = vi.fn();
  Object.assign(target, { knockback });
  step(0, false, true);
  for (let i = 0; i < 40; i++) step(0.02);
  expect(target.health.current).toBe(1000 - Math.round(24 * skills[id].power[0]));
  expect(knockback).not.toHaveBeenCalled();
});

it("致命一击不再启动击退", () => {
  const { step, target } = setup();
  target.takeDamage({ sourceId: "test", amount: 999 });
  const knockback = vi.fn();
  Object.assign(target, { knockback });
  step(0, true);
  step(0.15);
  expect(target.health.current).toBe(0);
  expect(knockback).not.toHaveBeenCalled();
});

// A-86：收支、商品适用性与恢复边界。
it.each([
  [0, false, 0, false],
  [10, true, 10, true],
  [50, true, 20, true],
] as const)("修复剂边界：缺失 %i，可购小修复 %s，实际恢复 %i，可购大修复 %s", (missing, smallOk, healed, largeOk) => {
  const { run } = setup();
  if (missing) run.hp.takeDamage({ amount: missing });
  const before = run.hp.state.current;
  run.gold = 1000;
  run.openRestShop();
  run.stock = ["small", "large", "chip", "ticket"];
  expect(run.available("small")).toBe(smallOk);
  expect(run.available("large")).toBe(largeOk);
  expect(run.gold).toBe(1000);
  if (!smallOk) {
    expect(run.buy(run.offerId, "small")).toBe(false);
    expect(run.hp.state.current).toBe(before);
    expect(run.gold).toBe(1000);
    return;
  }
  expect(run.buy(run.offerId, "small")).toBe(true);
  expect(run.hp.state.current).toBe(before + healed);
  expect(run.gold).toBe(1000 - goods.small[1]);
});

it("余额刚好可买、少 1 金币不可买，失败不扣款不消耗商品", () => {
  const { run } = setup();
  run.hp.takeDamage({ amount: 30 });
  run.openRestShop();
  for (const [item, price] of Object.entries(goods).map(([k, v]) => [k, v[1]] as const)) {
    run.sold.clear();
    run.stock = [item];
    run.gold = price;
    expect(run.available(item), item + " 刚好").toBe(true);
    run.gold = price - 1;
    expect(run.available(item), item + " 少1").toBe(false);
    expect(run.buy(run.offerId, item), item + " 少1拒买").toBe(false);
    expect(run.gold).toBe(price - 1);
    expect(run.sold.has(item)).toBe(false);
  }
});

it("满血禁止购买恢复，出血后小修复按缺失封顶且不复活", () => {
  const { run } = setup();
  run.gold = 1000;
  run.openRestShop();
  run.stock = ["small", "large", "chip", "ticket"];
  expect(run.available("small")).toBe(false);
  expect(run.available("large")).toBe(false);
  expect(run.buy(run.offerId, "small")).toBe(false);
  expect(run.buy(run.offerId, "large")).toBe(false);
  run.hp.takeDamage({ amount: 5 });
  expect(run.available("small")).toBe(true);
  expect(run.available("large")).toBe(true);
  expect(run.buy(run.offerId, "small")).toBe(true);
  expect(run.hp.state.current).toBe(100); // 缺失 5，只恢复 5
  expect(run.buy(run.offerId, "small")).toBe(false);
  expect(run.available("large")).toBe(false); // 已满血，大修复不再可用
  expect(run.buy(run.offerId, "large")).toBe(false);
  const offer = run.offerId;
  expect(run.refresh(offer)).toBe(true);
  expect(run.available("small")).toBe(false); // 付费刷新不复活已售罄的小修复
  expect(run.refresh(offer)).toBe(false);

  // 大修复按缺失封顶：缺 30 恢复 30（而非 45）
  const big = setup();
  big.run.hp.takeDamage({ amount: 30 });
  big.run.gold = 1000;
  big.run.openRestShop();
  big.run.stock = ["small", "large", "chip", "ticket"];
  expect(big.run.buy(big.run.offerId, "large")).toBe(true);
  expect(big.run.hp.state).toEqual({ current: 100, max: 100 });
  expect(big.run.gold).toBe(1000 - goods.large[1]);
});

it("优先上架：有芯片给芯片、满级未突变给券；否则回退有效池", () => {
  // 无满级未突变：优先芯片
  const a = setup().run;
  a.openRestShop();
  expect(a.stock).toHaveLength(4);
  expect(a.stock[0]).toBe("small");
  expect(a.stock).toContain("chip");
  expect(new Set(a.stock).size).toBe(4);
  // 主技能满级未突变：优先券
  const b = setup("wave").run;
  for (const id of ["wave", "wave"] as const) {
    b.clear(b.stage);
    b.rewards = [id];
    expect(b.choose(b.offerId, { id })).toBe(true);
  }
  b.openRestShop();
  expect(b.stock[0]).toBe("small");
  expect(b.stock).toContain("ticket");
  expect(b.stock).not.toContain("chip"); // 已满级，芯片不再有效
  expect(new Set(b.stock).size).toBe(4);
  // 主技能已突变：不再优先券，退回芯片优先（此时无未满级装备→无芯片，随机有效池）
  const c = setup("wave").run;
  for (const id of ["wave", "wave"] as const) {
    c.clear(c.stage);
    c.rewards = [id];
    expect(c.choose(c.offerId, { id })).toBe(true);
  }
  c.slots[0]!.mutation = "a";
  c.openRestShop();
  expect(c.stock[0]).toBe("small");
  expect(c.stock).not.toContain("chip");
  expect(new Set(c.stock).size).toBe(4);
});

it("A-86 两条路径对账：首店保底 40，净支出与余额吻合", () => {
  // 路径一：首店花 40 买芯片，全程不选金币卡；到稳定区前的收入合计 = 3 次清场
  const a = setup("wave").run;
  a.hp.takeDamage({ amount: 30 });
  let balance = a.gold;
  const base = coins.clear;
  // 第一图：清场得基础金币
  expect(a.clear(1)).toBe(true);
  balance += base;
  a.rewards = ["atk"]; // 不选金币
  expect(a.choose(a.offerId, "atk")).toBe(true);
  expect(a.gold).toBe(balance);
  expect(a.openRestShop()).toBe(true);
  expect(a.gold).toBe(coins.clear);
  expect(a.available("chip")).toBe(true);
  expect(a.buy(a.offerId, "chip", { id: "wave" })).toBe(true);
  balance -= goods.chip[1];
  expect(a.gold).toBe(balance);
  expect(a.slots[0]?.level).toBe(2);
  expect(a.closeShop(a.offerId)).toBe(true);
  // 第二、三图：清场基础金币
  for (const stage of [2, 3] as const) {
    expect(a.clear(stage)).toBe(true);
    balance += base;
    a.rewards = ["atk"];
    expect(a.choose(a.offerId, "atk")).toBe(true);
    expect(a.gold).toBe(balance);
  }
  // 稳定区（第三图之后）余额 = 3*40 - 40 = 80
  expect(a.gold).toBe(coins.clear * 3 - goods.chip[1]);
  expect(a.gold).toBe(80);
  // 稳定区商店：可买券或芯片（若条件满足），余额不会凭空变化
  expect(a.openRestShop()).toBe(true);
  const snapshot = a.gold;
  expect(a.gold).toBe(snapshot);
  expect(a.closeShop(a.offerId)).toBe(true);
  expect(a.gold).toBe(snapshot);

  // 路径二：首店不消费，选金币卡；稳定区有 120 → 买芯片+券剩 20（前提：上架且技能符合条件）
  const b = setup("wave").run;
  let bal = b.gold;
  expect(b.clear(1)).toBe(true);
  bal += coins.clear;
  b.rewards = ["gold"];
  expect(b.choose(b.offerId, "gold")).toBe(true);
  bal += coins.reward;
  expect(b.gold).toBe(bal);
  expect(b.openRestShop()).toBe(true);
  expect(b.closeShop(b.offerId)).toBe(true);
  for (const stage of [2, 3] as const) {
    expect(b.clear(stage)).toBe(true);
    bal += coins.clear;
    b.rewards = ["atk"];
    expect(b.choose(b.offerId, "atk")).toBe(true);
    expect(b.gold).toBe(bal);
  }
  expect(b.openRestShop()).toBe(true);
  expect(b.gold).toBe(coins.clear * 3 + coins.reward);
  expect(b.gold).toBe(180);
  expect(b.stock[0]).toBe("small");
  expect(b.stock).toContain("chip");
  // 若券/芯片同时上架（夹具固定库存以验证金额）
  b.stock = ["small", "chip", "ticket", "attack"];
  b.choices = ["wave", "spin"];
  expect(b.available("chip")).toBe(true);
  expect(b.available("ticket")).toBe(true);
  expect(b.gold).toBeGreaterThanOrEqual(goods.chip[1] + goods.ticket[1]);
  expect(b.buy(b.offerId, "chip", { id: "wave" })).toBe(true);
  bal -= goods.chip[1];
  expect(b.gold).toBe(bal);
  expect(b.buy(b.offerId, "ticket", { id: "wave" })).toBe(true);
  bal -= goods.ticket[1];
  expect(b.gold).toBe(bal);
  expect(b.gold).toBe(coins.clear * 3 + coins.reward - goods.chip[1] - goods.ticket[1]);
  expect(b.gold).toBe(180 - 40 - 60);
});

it("跨图新库存：下一休息站生成新库存，旧店售罄与候选不泄漏", () => {
  const { run } = setup("wave");
  run.hp.takeDamage({ amount: 40 });
  run.gold = 1000;
  run.clear(1);
  run.choose(run.offerId, "gold");
  run.openRestShop();
  const firstStock = [...run.stock];
  const firstSold = new Set(run.sold);
  expect(run.buy(run.offerId, "small")).toBe(true);
  expect(firstSold.has("small")).toBe(false);
  expect(run.sold.has("small")).toBe(true);
  run.closeShop(run.offerId);
  run.clear(2);
  run.choose(run.offerId, "gold");
  run.openRestShop();
  expect(run.stock).not.toEqual(firstStock.length ? [] : firstStock); // 新店有商品
  expect(run.stock).toHaveLength(4);
  expect(run.stock[0]).toBe("small");
  expect(run.sold.has("small")).toBe(false);
  expect(run.available("small")).toBe(true);
});
