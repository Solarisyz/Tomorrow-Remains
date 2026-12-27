import { attributes, coins, goods, skills, skillIds, mutationChance, type Mutation, type Level, type Attribute, type Good, type Skill } from "../config/build";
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
  private pending = false;
  private restReturnPhase?: "battle" | "boss";
  get canAttune() { return this.phase === "shop" && this.pending; }
  readonly hp = new Health(this.stats.value.hp);
  readonly slots: (Equipped | undefined)[] = [undefined, undefined];
  private readonly elites = new Set<string>();
  private serial = 0;
  shield = 0;
  shieldRemaining = 0;
  gold = 0;
  stage = 1;
  phase: Phase = "opening";
  choices: Skill[] = [];
  attrs: Attribute[] = [];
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
    private readonly lastRewardStage = 4,
  ) {
    this.choices = openingGift
      ? paths.map(path => this.sample(skillIds.filter(id => affinity[id] === path), 1)[0])
      : this.draw();
  }

  cooldown(id: Skill, level: Level) {
    return skills[id].cd[level - 1] * (1 - this.stats.value.cdr);
  }

  protected setRanks(levels: Ranks) {
    this.levels = Object.freeze({ ...levels });
    this.stats.set("resonance", levels.blade >= 2 ? { haste: tuning.quake.haste } : {});
  }

  attune(offer: string, path: Path) {
    if (!this.canAttune || offer !== this.offerId || !paths.includes(path) || this.levels[path] >= maxRank) return false;
    this.setRanks({ ...this.levels, [path]: this.levels[path] + 1 });
    this.pending = false;
    this.serial++;
    return true;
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

  choose(offer: string, choice: Selection | Attribute | "gold") {
    if (offer !== this.offerId || (this.phase !== "opening" && this.phase !== "reward")) return false;
    if (typeof choice === "object") {
      if (!this.choices.includes(choice.id) || !this.equip(choice)) return false;
    } else if (this.phase === "opening") return false;
    else if (choice === "gold") this.gold += coins.reward;
    else {
      if (!this.attrs.includes(choice)) return false;
      const value = attributes[choice][1];
      this.apply({ [choice]: value }, choice === "hp" ? value : 0);
    }
    this.serial++;
    if (this.phase === "opening") {
      if (this.openingGift && typeof choice === "object") this.setRanks({ ...this.levels, [affinity[choice.id]]: 1 });
      this.phase = this.stage > this.lastRewardStage ? "boss" : "battle";
    } else {
      this.pending = true;
      this.phase = "shop";
      this.restock();
      this.choices = this.draw();
    }
    return true;
  }

  private restock() {
    const pool = (Object.keys(goods) as Good[]).filter(g => g !== "small" && this.useful(g));
    this.stock = ["small", ...this.sample(pool,3)];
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
        return this.choices.length > 0;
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
    this.choices = this.draw();
    const pool = (Object.keys(attributes) as Attribute[]).filter(
      (k) => this.stats.preview({ [k]: attributes[k][1] })[k] > this.stats.value[k],
    );
    const priority: Attribute[] = this.sample(
      pool.filter((k) => k !== "speed" && k !== "cdr"),
      1,
    );
    this.attrs = [
      ...priority,
      ...this.sample(
        pool.filter((k) => !priority.includes(k)),
        3 - priority.length,
      ),
    ];
    return true;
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

  depart(offer: string) {
    if (this.phase !== "shop" || offer !== this.offerId || this.restReturnPhase) return;
    this.clearShop();
    this.resetEncounter();
    this.phase = ++this.stage > this.lastRewardStage ? "boss" : "battle";
    return this.phase;
  }

  private clearShop() {
    this.pending = false;
    this.sold.clear();
    this.stock = [];
    this.choices = [];
    this.attrs = [];
    this.serial++;
  }
}
