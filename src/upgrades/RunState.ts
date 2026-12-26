import {
  attributes, coins, goods, schoolEntryBuilds, schoolEntryGold, skillIds, type Attribute, type Good, type Skill,
} from "../config/build";
import { gardenCombat } from "../config/skyGarden";
import type { DamageResolver } from "../combat/DamageResolver";
import { Health } from "../core/Health";
import { PlayerStats, type Changes } from "../player/PlayerStats";

export interface Equipped {
  id: Skill;
  level: 1 | 2;
  remaining: number;
  total: number;
}
type Phase = "opening" | "battle" | "reward" | "shop" | "boss" | "ended";
export interface Selection {
  id: Skill;
  slot?: number;
}

export class RunState {
  readonly stats = new PlayerStats();
  readonly hp = new Health(this.stats.value.hp);
  readonly slots: (Equipped | undefined)[] = [undefined, undefined];
  private readonly elites = new Set<string>();
  private serial = 0;
  shield = 0;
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

  constructor(private readonly random = Math.random) {
    this.choices = this.draw();
  }

  static atSchoolEntry(entry: keyof typeof schoolEntryBuilds): RunState {
    const run = new RunState();
    const { overloadLevel, hpBonus, atk, haste } = schoolEntryBuilds[entry];
    const hp = gardenCombat.health + hpBonus - run.stats.value.hp;
    run.stats.set("school-entry", { hp, atk, haste });
    run.hp.resize(run.stats.value.hp, Math.max(0, hp));
    run.slots[0] = { id: "wave", level: 2, remaining: 0, total: 0 };
    run.slots[1] = { id: "boost", level: overloadLevel, remaining: 0, total: 0 };
    run.gold = schoolEntryGold;
    run.choices = [];
    run.phase = "battle";
    return run;
  }

  // 登顶存档保持只读，每次挑战都从同一份构筑和剩余计时开始。
  startBossAttempt() {
    const attempt = new RunState();
    attempt.phase = "boss";
    attempt.stage = this.stage;
    attempt.choices = [];
    attempt.stats.copyFrom(this.stats);
    const { max, current } = this.hp.state;
    attempt.hp.resize(max, max);
    attempt.hp.takeDamage({ amount: max - current });
    attempt.gold = this.gold;
    attempt.shield = this.shield;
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
    const upgrades = this.slots.flatMap((s) => (s?.level === 1 ? [s.id] : []));
    const unused = skillIds.filter((id) => !this.slots.some((s) => s?.id === id));
    return [...upgrades, ...this.sample(unused, 3 - upgrades.length)];
  }

  private equip({ id, slot }: Selection) {
    const index = this.slots.findIndex((s) => s?.id === id);
    if (index >= 0) {
      const old = this.slots[index]!;
      if (old.level === 2) return false;
      old.level = 2;
    } else {
      const free = this.slots.indexOf(undefined);
      const dest = free >= 0 ? free : slot;
      if (dest !== 0 && dest !== 1) return false;
      this.slots[dest] = { id, level: 1, remaining: 0, total: 0 };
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
    if (this.phase === "opening") this.phase = "battle";
    else {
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

  openRestShop() {
    if (this.phase !== "battle") return false;
    this.phase = "shop";
    this.serial++;
    this.choices = this.draw();
    this.restock();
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
        return this.slots.some((s) => s?.level === 1);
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
      if (item === "chip" && !this.slots.some((s) => s?.id === selection.id)) return false;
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
  clear(stage: number, { preserveEffects = false } = {}) {
    if (this.phase !== "battle" || this.stage !== stage || !this.hp.state.current) return false;
    if (!preserveEffects) {
      this.stats.advance(Infinity);
      this.shield = 0;
      this.hp.resize(this.stats.value.hp);
    }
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
    this.shield = 0;
    for (const s of this.slots) if (s) s.total = s.remaining = 0;
  }

  closeShop(offer: string) {
    if (this.phase !== "shop" || offer !== this.offerId) return false;
    this.phase = "battle";
    this.serial++;
    this.sold.clear();
    this.stock = [];
    this.choices = [];
    this.attrs = [];
    return true;
  }

  depart(offer: string, { preserveEffects = false } = {}) {
    if (!this.closeShop(offer)) return;
    if (!preserveEffects) this.resetEncounter();
    this.phase = ++this.stage > 4 ? "boss" : "battle";
    return this.phase;
  }
}
