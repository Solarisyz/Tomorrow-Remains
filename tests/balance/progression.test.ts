import { expect, it, vi } from "vitest";
import { ExpeditionRun, gardenRewards, schoolRewards } from "../../src/upgrades/ExpeditionRun";
import { isPath, isSkill, type Reward } from "../../src/upgrades/RunState";
import { affinity, paths, linkIds, linked, type Path } from "../../src/config/resonance";
import { goods, coins } from "../../src/config/build";

// 在测试模块内切换对照组，不改动生产配置或其他 Agent 的经济参数。
vi.mock("../../src/config/build", async importOriginal => {
  const config = await importOriginal<typeof import("../../src/config/build")>();
  return import.meta.env.VITE_BALANCE_CASE === "before"
    ? { ...config, rewardWeights: { gold:35, attribute:35, skill:20, resonance:10 } }
    : config;
});
vi.mock("../../src/config/resonance", async importOriginal => {
  const config = await importOriginal<typeof import("../../src/config/resonance")>();
  return ["before","weight"].includes(import.meta.env.VITE_BALANCE_CASE)
    ? { ...config, expeditionRankGain:1 } : config;
});

const strategies = ["主修","双槽","共鸣","对照"] as const;
type Strategy = typeof strategies[number];
function check(ok: boolean) {
  if (!ok) throw Error("非法交易或阶段");
}

function simulate(seed: number, path: Path, strategy: Strategy) {
  let state = seed;
  const r = new ExpeditionRun("garden", () =>
    ((state = (Math.imul(1664525,state) + 1013904223) >>> 0) / 4294967296));
  const main = r.choices.find(id => affinity[id] === path)!;
  const mutation = seed % 2 ? "a" : "b";
  check(r.choose(r.offerId,{id:main}));
  const primary = () => r.slots[0]!;
  const counts: Record<string,number> = { 券突变:0 };
  const flag = (key:string, yes:unknown) => { counts[key] = yes ? 1 : counts[key] ?? 0; };
  const log: string[] = [];
  let balance = 0;
  function snapshot(stage:string) {
    check(balance === r.gold);
    flag(stage+"升级",primary().level >= 2);
    flag(stage+"满级",primary().level === 3);
    flag(stage+"突变",primary().mutation);
    flag(stage+"双槽",r.slots[1]);
    counts[stage+"金币"] = r.gold;
    log.push(stage+" "+r.gold+" "+r.slots.map(s=>s && s.id+s.level+(s.mutation??"")).join("/")+" "+paths.map(p=>r.ranks[p]).join(""));
  }
  function priority(id:Reward) {
    if (strategy === "共鸣" && isPath(id)) return id === path ? 0 : 1;
    if (id === main) return 2;
    if (isSkill(id) && !r.slots[1]) return strategy === "双槽" ? 1 : 3;
    if (id === "gold") return 4;
    if (isPath(id)) return 5;
    if (!isSkill(id)) return 6;
    return id === r.slots[1]?.id ? 7 : 8;
  }
  for (const stage of [...gardenRewards, schoolRewards.corridor, schoolRewards.lab]) {
    check(r.clear(stage));
    flag("见共鸣",r.rewards.some(isPath));
    const id = [...r.rewards].sort((a,b)=>priority(a)-priority(b))[0];
    log.push(r.rewards.join("/")+"→"+id);
    flag("见突变",primary().level===3 && r.rewards.includes(main));
    const branch = r.slots.some(s=>s?.id===id && s.level===3);
    flag("清场突变",branch && id===main);
    const token = r.offerId;
    check(r.choose(token,isSkill(id)?{id,slot:1,mutation:branch?mutation:undefined}:id));
    check(!r.choose(token,"gold"));
    balance += coins.clear + (id==="gold"?coins.reward:0);
    snapshot("强化"+stage);
    if (stage !== gardenRewards.at(-1) && stage !== schoolRewards.lab) continue;
    if (strategy !== "对照") {
      check(r.openRestShop());
      log.push(r.stock.join("/"));
      for (;;) {
        const full = primary().level===3;
        const chip = !full && r.available("chip");
        const ticket = r.available("ticket");
        const fill = strategy==="双槽" && !r.slots[1] && ticket;
        const target = fill ? r.choices.find(x=>x!==main) : main;
        const item = !fill && chip ? "chip" : "ticket";
        if (full && !primary().mutation) {
          flag("缺货",!r.stock.includes("ticket") || r.sold.has("ticket"));
          flag("缺钱",r.stock.includes("ticket") && !r.sold.has("ticket") && r.gold<goods.ticket[1]);
          flag("券内生成",r.choices.includes(main));
          flag("见突变",ticket && r.choices.includes(main));
          flag("放弃",fill && r.choices.includes(main));
        }
        if (!target || !r.available(item) || !r.choices.includes(target)) break;
        check(r.buy(r.offerId,item,{id:target,mutation:!fill && full?mutation:undefined}));
        flag("券突变",!fill && full);
        balance -= goods[item][1];
        log.push(item+"→"+target);
      }
      check(r.closeShop(r.offerId));
    }
    snapshot(stage === gardenRewards.at(-1) ? "首店":"登顶");
  }
  for (const p of paths) for (let n=1;n<=4;n++) flag(p+n,r.ranks[p]>=n);
  flag("主线终阶",r.ranks[path]===4);
  for (const key of linkIds) flag(key,linked(r.ranks,key));
  flag("联动",linkIds.some(k=>linked(r.ranks,k)));
  check(r.phase === "boss");
  const boss = r.startBossAttempt();
  check(boss.gold===balance && boss.ranks[path]===r.ranks[path] && boss.slots[0]?.mutation===primary().mutation);
  return {counts,log};
}

const size = Number(import.meta.env.VITE_BALANCE_N ?? 12);
for (const strategy of strategies) for (const path of paths) {
  it(strategy+" "+path, {timeout:120000},()=>{
    const total:Record<string,number> = {};
    for (let seed=1;seed<=size;seed++) {
      try {
        const {counts,log} = simulate(seed,path,strategy);
        if (Number(import.meta.env.VITE_BALANCE_SEED)===seed) console.log(strategy,path,seed,log);
        for (const [k,v] of Object.entries(counts)) total[k]=(total[k]??0)+v;
      } catch (cause) { throw Error("seed="+seed,{cause}); }
    }
    expect(total["清场突变"]+total["券突变"]).toBe(total["登顶突变"]);
    expect(total["登顶满级"]).toBeGreaterThanOrEqual(total["登顶突变"]);
    if (size>=1000) console.log("RESULT "+JSON.stringify({strategy,path,size,total}));
  });
}
