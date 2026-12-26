import { expect, it, vi } from "vitest";
import { PlayerStats } from "../../src/player/PlayerStats";
import { RunState } from "../../src/upgrades/RunState";
import { Health } from "../../src/core/Health";
import { DamageResolver } from "../../src/combat/DamageResolver";
import { CombatController } from "../../src/combat/CombatController";
import { ActionButtons } from "../../src/core/inputState";
import { academyAttacks } from "../../src/levels/AcademySlash";
import { skills, type Skill } from "../../src/config/build";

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
it("V10 双栏满级后只剩两个有效替换，取消无损失", () => {
  const { run: r } = setup();
  for (const id of ["spin", "dash", "spin"] as const) {
    r.clear(r.stage);
    expect(r.choose(r.offerId, { id })).toBe(true);
    r.depart(r.offerId);
  }
  r.clear(4);
  expect(r.choices).toEqual(["wave", "boost"]);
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
  expect(r.gold).toBe(30);
  r.choose(offer, "gold");
  expect(r.choose(offer, "gold")).toBe(false);
  expect(r.gold).toBe(130);
  r.stock = ["chip", "ticket", "attack", "small"];
  expect(r.buy(r.offerId, "chip")).toBe(false);
  expect(r.buy(r.offerId, "ticket")).toBe(false);
  expect(r.gold).toBe(130);
  expect(r.buy(r.offerId, "small")).toBe(true);
  expect(r.buy(r.offerId, "small")).toBe(false);
  expect(r.buy(r.offerId, "attack")).toBe(true);
  expect(r.stats.value.atk).toBe(27);
  expect(r.hp.state.current).toBe(90);
  expect(r.gold).toBe(30);
});
it("V15–16 四次模拟结算，状态继承与新局隔离", () => {
  const { run: r } = setup();
  r.hp.takeDamage({ amount: 20 });
  for (let i = 1; i <= 4; i++) {
    r.stats.set("temp", { atk: 2 }, {}, 5);
    expect(r.clear(i)).toBe(true);
    expect(r.choose(r.offerId, "atk")).toBe(true);
    expect(r.depart(r.offerId)).toBe(i === 4 ? "boss" : "battle");
  }
  expect(r.stats.value.atk).toBe(44);
  expect(r.gold).toBe(120);
  expect(r.hp.state.current).toBe(80);
  expect(new RunState().gold).toBe(0);
});

it.each([
  ["entrance", 120, 24, 1, 1],
  ["stable", 140, 29, 1.15, 2],
] as const)("教学楼直达构筑 %s", (stage, hp, atk, haste, overloadLevel) => {
  const run = RunState.atSchoolEntry(stage);
  expect(run.hp.state).toEqual({ current: hp, max: hp });
  expect(run.stats.value).toMatchObject({ hp, atk, haste });
  expect(run.slots).toMatchObject([{ id: "wave", level: 2 }, { id: "boost", level: overloadLevel }]);
  expect(run.gold).toBe(130);
  expect(run.openRestShop()).toBe(true);
  expect(run.openRestShop()).toBe(false);
});

it("第一章跨区和离店继承生命、槽位、属性、金币、护盾和冷却", () => {
  const { run } = setup("wave");
  run.stats.set("build", { hp: 25, atk: 5 });
  run.stats.set("boost", { haste: 0.3 }, {}, 4);
  run.hp.resize(125);
  run.hp.takeDamage({ amount: 28 });
  run.shield = 12;
  run.slots[0]!.remaining = 2.5;
  run.slots[0]!.total = 4;
  expect(run.clear(1, { preserveEffects: true })).toBe(true);
  expect(run.choose(run.offerId, "gold")).toBe(true);
  expect(run.depart(run.offerId, { preserveEffects: true })).toBe("battle");

  expect(run.openRestShop()).toBe(true);
  const openingOffer = run.offerId;
  expect(run.buy(openingOffer, "small")).toBe(true);
  expect(run.hp.state).toEqual({ current: 92, max: 125 });
  expect(run.closeShop(openingOffer)).toBe(false);
  const finalOffer = run.offerId;
  expect(run.closeShop(finalOffer)).toBe(true);
  expect(run.openRestShop()).toBe(true);
  expect(run.buy(finalOffer, "small")).toBe(false);
  expect(run.gold).toBe(100);
  expect(run.shield).toBe(12);
  expect(run.stats.value).toMatchObject({ atk: 29, haste: 1.3 });
  expect(run.stats.remaining("boost")).toBe(4);
  expect(run.slots[0]).toEqual({ id: "wave", level: 1, remaining: 2.5, total: 4 });
  expect(run.stage).toBe(2);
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
  r.stock = ["ticket"];
  const old = r.offerId,
    options = [...r.choices];
  expect(r.buy(old, "ticket")).toBe(false);
  expect(r.choices).toEqual(options);
  expect(r.buy(old, "ticket", { id: "wave" })).toBe(true);
  expect(r.slots[1]?.id).toBe("wave");
  expect(r.gold).toBe(0);
  expect(r.buy(old, "ticket", { id: "spin" })).toBe(false);
});

it.each([true, false])("V18 两条构筑路线四次集成结算，高速剑术 %s", (melee) => {
  const r = setup(melee ? "dash" : "wave").run;
  function finish(choice: Parameters<RunState["choose"]>[1]) {
    expect(r.clear(r.stage)).toBe(true);
    // 固定本用例的候选内容，抽取边界另测。
    if (typeof choice === "object") r.choices = [choice.id];
    else if (choice !== "gold") r.attrs = [choice];
    expect(r.choose(r.offerId, choice)).toBe(true);
  }
  finish({ id: melee ? "boost" : "dash" });
  r.depart(r.offerId);
  finish(melee ? "haste" : "cdr");
  r.depart(r.offerId);
  finish(melee ? { id: "boost" } : "gold");
  if (!melee) {
    r.stock = ["chip"];
    expect(r.buy(r.offerId, "chip", { id: "dash" })).toBe(true);
  }
  r.depart(r.offerId);
  finish(melee ? "atk" : { id: "wave" });
  expect(r.depart(r.offerId)).toBe("boss");
  const c = new CombatController(undefined, r, new DamageResolver(() => 0.99));
  const target = dummy(),
    buttons = new ActionButtons();
  buttons.set("skill2", true);
  c.update(0, { aim, move: origin, buttons: buttons.sample(), pointerWorld: null }, origin, [target]);
  expect(r.gold).toBe(melee ? 120 : 90);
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
  run.buy(run.offerId,"small");
  const offer=run.offerId;
  expect(run.refresh(offer)).toBe(true);
  expect(run.refresh(offer)).toBe(false);
  expect(run.gold).toBe(80);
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

it.each(["spin", "wave", "dash"] as const)("%s 单次施法只触发一次受击反馈", id => {
  const { step, target } = setup(id);
  if (id === "dash") target.position.x = 20;
  const knockback = vi.fn();
  Object.assign(target, { knockback });
  step(0, false, true);
  for (let i = 0; i < 40; i++) step(0.02);
  expect(knockback.mock.calls).toEqual([[origin, id === "spin" ? skills.spin.push : 12, 0.16]]);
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
