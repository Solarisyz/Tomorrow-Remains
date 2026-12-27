import { attributes, rewardWeights, coins, goods, skills, skillIds, mutationChance, type Mutation, type Level, type Attribute, type Good, type Skill } from "../config/build";
import { affinity, maxRank, paths, tuning, type Path, type Ranks } from "../config/resonance";
import type { DamageResolver } from "../combat/DamageResolver";
import { Health } from "../core/Health";
import { PlayerStats, type Changes } from "../player/PlayerStats";

export interface Equipped {
  id: Skill;
  level: Level;
  mutation?: Mutation;
  charges?: number;
  remaining: number;
  total: number;
}
export type Reward = Skill | Attribute | Path | "gold";
export const isPath = (id: Reward): id is Path => paths.some(path => path === id);
export const isSkill = (id: Reward): id is Skill => skillIds.some(skill => skill === id);
type Phase = "opening" | "battle" | "reward" | "shop" | "boss" | "ended";
export interface Selection {
  id: Skill;
  slot?: number;
  mutation?: Mutation;
}

export class RunState {
  readonly stats = new PlayerStats();
  private levels: Readonly<Ranks> = { blade: 0, star: 0, shade: 0 };
  get ranks() { return this.levels; }
  private restReturnPhase?: "battle" | "boss";
  readonly hp = new Health(this.stats.value.hp);
  readonly slots: (Equipped | undefined)[] = [undefined, undefined];
  private readonly elites = new Set<string>();
  private serial = 0;
  shield = 0;
  shieldRemaining = 0;
  gold = 0;
  protected readonly lastRewardStage: number = 4;
  stage = 1;
  phase: Phase = "opening";
  choices: Skill[] = [];
  rewards: readonly Reward[] = [];
  stock: Good[] = [];
  readonly sold = new Set<Good>();
  private static runs = 0;
  readonly runId = ++RunState.runs;
  get offerId() {
    return [this.runId, this.stage, this.phase, this.serial].join("/");
  }

  constructor(
    private readonly random = Math.random,
    readonly openingGift = false,
  ) {
    this.choices = openingGift
      ? paths.map(path => this.sample(skillIds.filter(id => affinity[id] === path), 1)[0])
      : this.draw();
  }

  cooldown(id: Skill, level: Level) {
    return skills[id].cd[level - 1] * (1 - this.stats.value.cdr);
  }

  protected readonly rankGain: number = 1;

  previewResonance(path: Path) {
    const current = this.ranks[path];
    const target = Math.min(maxRank, current + this.rankGain);
    return { current, target };
  }

  protected setRanks(levels: Ranks) {
    this.levels = Object.freeze({ ...levels });
    this.stats.set("resonance", levels.blade >= 2 ? { haste: tuning.quake.haste } : {});
  }

  // 登顶存档保持只读，每次挑战都从同一份构筑和剩余计时开始。
  startBossAttempt() {
    const attempt = new RunState();
    attempt.phase = "boss";
    attempt.stage = this.stage;
    attempt.choices = [];
    attempt.setRanks(this.ranks);
    attempt.stats.copyFrom(this.stats);
    const { max, current } = this.hp.state;
    attempt.hp.resize(max, max);
    attempt.hp.takeDamage({ amount: max - current });
    attempt.gold = this.gold;
    attempt.shield = this.shield;
    attempt.shieldRemaining = this.shieldRemaining;
    this.slots.forEach((slot, i) => { attempt.slots[i] = slot && { ...slot }; });
    return attempt;
  }

  receiveDamage(resolver: DamageResolver, damage: number, sourceId: string) {
    const { def, reduction } = this.stats.value;
    const defense = { def, reduction, shield: this.shield };
    const result = resolver.hit(
      { sourceId, instance: resolver.next(), segment: 0, kind: "enemy", fixed: damage, multiplier: 0 },
      { id: "player", health: this.hp.state, takeDamage: request => this.hp.takeDamage(request) },
      new Set(), defense,
    );
    this.shield = defense.shield;
    return result;
  }

  private sample<T>(items: T[], n: number) {
    const pool = items.slice(),
      result: T[] = [];
    while (pool.length && result.length < n)
      result.push(pool.splice(Math.floor(this.random() * pool.length), 1)[0]);
    return result;
  }

  private draw() {
    // 每个已满级且未突变的技能独立掷一次。候选随报价保存，返回或换栏不会重抽。
    const owned = this.slots.flatMap(s => {
      if (!s || s.mutation) return [];
      return s.level < 3 || this.random() < mutationChance ? [s.id] : [];
    });
    const unused = skillIds.filter(id => !this.slots.some(s => s?.id === id));
    return [...owned, ...this.sample(unused, 3 - owned.length)];
  }

  private equip({ id, slot, mutation }: Selection) {
    const old = this.slots.find(s => s?.id === id);
    if (old) {
      if (old.mutation) return false;
      if (old.level === 3) {
        if (mutation !== "a" && mutation !== "b") return false;
        old.mutation = mutation;
      } else {
        if (mutation !== undefined) return false;
        old.level = old.level === 1 ? 2 : 3;
      }
    } else {
      if (mutation !== undefined) return false;
      const free = this.slots.indexOf(undefined);
      const dest = free >= 0 ? free : slot;
      if (dest !== 0 && dest !== 1) return false;
      const level = this.slots[dest]?.level === 3 ? 2 : 1;
      this.slots[dest] = { id, level, remaining: 0, total: 0 };
    }
    return true;
  }

  swap() {
    if (this.phase !== "shop") return;
    this.slots.reverse();
    this.serial++;
  }

  choose(offer: string, choice: Selection | Attribute | Path | "gold") {
    if (offer !== this.offerId) return false;
    if (this.phase === "opening") {
      if (typeof choice !== "object" || !this.choices.includes(choice.id) || !this.equip(choice)) return false;
      if (this.openingGift) this.setRanks({ ...this.levels, [affinity[choice.id]]: 1 });
    } else {
      const id = typeof choice === "object" ? choice.id : choice;
      if (this.phase !== "reward" || !this.rewards.includes(id)) return false;
      if (typeof choice === "object") {
        if (!isSkill(choice.id) || !this.equip(choice)) return false;
      } else if (choice === "gold") this.gold += coins.reward;
      else if (isPath(choice)) {
        const { current, target } = this.previewResonance(choice);
        if (current === target) return false;
        this.setRanks({ ...this.levels, [choice]: target });
      } else {
        if (!Object.hasOwn(attributes, choice)) return false;
        const value = attributes[choice][1];
        this.apply({ [choice]: value }, choice === "hp" ? value : 0);
      }
      this.stage++;
      this.rewards = [];
    }
    this.serial++;
    this.choices = [];
    this.phase = this.stage > this.lastRewardStage ? "boss" : "battle";
    return true;
  }

  private restock() {
    const pool = (Object.keys(goods) as Good[]).filter(g => g !== "small" && this.useful(g));
    const preferred: Good | undefined = this.slots.some(s => s && s.level === 3 && !s.mutation)
      ? pool.includes("ticket") ? "ticket" : undefined
      : pool.includes("chip") ? "chip" : pool.includes("ticket") ? "ticket" : undefined;
    if (!preferred) return void (this.stock = ["small", ...this.sample(pool, 3)]);
    const rest = pool.filter(g => g !== preferred);
    this.stock = ["small", preferred, ...this.sample(rest, 2)];
  }

  // 同一休息站再次进入沿用原库存，避免关店后免费刷新。
  private savedRest?: { stage: number; stock: Good[]; choices: Skill[]; sold: Good[] };

  openRestShop() {
    if (this.phase !== "battle" && this.phase !== "boss") return false;
    this.restReturnPhase = this.phase;
    this.phase = "shop";
    this.serial++;
    const saved = this.savedRest;
    if (saved?.stage === this.stage) {
      this.stock = saved.stock;
      this.choices = saved.choices;
      for (const item of saved.sold) this.sold.add(item);
    } else {
      this.choices = this.draw();
      this.restock();
    }
    return true;
  }

  refresh(offer: string) {
    if (this.phase !== "shop" || offer !== this.offerId || this.gold < coins.refresh) return false;
    this.gold -= coins.refresh;
    this.serial++;
    for (const good of this.stock) if (good !== "small") this.sold.delete(good);
    this.restock();
    this.choices = this.draw();
    return true;
  }

  private apply(add: Changes, heal = 0) {
    this.stats.set(this.offerId, add);
    this.hp.resize(this.stats.value.hp, heal);
  }
  private useful(item: Good) {
    switch (item) {
      case "small":
      case "large":
        return this.hp.state.current < this.hp.state.max;
      case "chip":
        return this.slots.some(s => s && s.level < 3);
      case "cooling":
        return this.stats.preview(goods.cooling[2]).cdr > this.stats.value.cdr;
      case "ticket":
        return true;
      default:
        return true;
    }
  }
  available(item: Good) {
    return (
      this.phase === "shop" &&
      this.stock.includes(item) &&
      !this.sold.has(item) &&
      this.gold >= goods[item][1] &&
      this.useful(item)
    );
  }
  buy(offer: string, item: Good, selection?: Selection) {
    if (offer !== this.offerId || !this.available(item)) return false;
    if (item === "ticket" || item === "chip") {
      if (!selection || !this.choices.includes(selection.id)) return false;
      if (item === "chip" && !this.slots.some(s => s?.id === selection.id && s.level < 3)) return false;
      if (!this.equip(selection)) return false;
      this.choices = this.draw();
    } else {
      const effect = goods[item][2];
      if ("heal" in effect) this.hp.resize(this.hp.state.max, effect.heal);
      else this.apply(effect);
    }
    this.gold -= goods[item][1];
    this.sold.add(item);
    this.serial++;
    return true;
  }
  elite(id: string) {
    const key = this.stage + "/" + id;
    if (this.phase !== "battle" || this.elites.has(key)) return;
    this.elites.add(key);
    this.gold += coins.elite;
  }
  clear(stage: number) {
    if (this.phase !== "battle" || this.stage !== stage || !this.hp.state.current) return false;
    this.resetEncounter();
    this.phase = "reward";
    this.gold += coins.clear;
    this.rewards = this.drawRewards();
    return true;
  }

  private drawRewards() {
    const pools: Record<keyof typeof rewardWeights, Reward[]> = {
      gold: ["gold"],
      attribute: (Object.keys(attributes) as Attribute[]).filter(k =>
        this.stats.preview({ [k]: attributes[k][1] })[k] > this.stats.value[k]),
      skill: skillIds.filter(id => {
        const slot = this.slots.find(s => s?.id === id);
        return !slot?.mutation;
      }),
      resonance: paths.filter(path => this.levels[path] < maxRank),
    };
    // 类别仅在抽空时退出，类内等概率、不放回。返回子菜单时沿用整组报价。
    const result: Reward[] = [];
    const categories = Object.keys(pools) as (keyof typeof pools)[];
    while (result.length < 3) {
      const active = categories.filter(k => pools[k].length);
      let roll = this.random() * active.reduce((sum, k) => sum + rewardWeights[k], 0);
      const key = active.find(k => (roll -= rewardWeights[k]) < 0)!;
      const pool = pools[key];
      result.push(pool.splice(Math.floor(this.random() * pool.length), 1)[0]);
    }
    return result;
  }

  resetEncounter() {
    this.stats.advance(Infinity);
    this.hp.resize(this.stats.value.hp);
    this.shield = this.shieldRemaining = 0;
    for (const s of this.slots) if (s) {
      s.total = s.remaining = 0;
      delete s.charges;
    }
  }

  closeShop(offer: string) {
    if (this.phase !== "shop" || offer !== this.offerId || !this.restReturnPhase) return false;
    this.savedRest = { stage: this.stage, stock: this.stock, choices: this.choices, sold: [...this.sold] };
    this.phase = this.restReturnPhase;
    this.restReturnPhase = undefined;
    this.clearShop();
    return true;
  }

  private clearShop() {
    this.sold.clear();
    this.stock = [];
    this.choices = [];
    this.serial++;
  }
}
