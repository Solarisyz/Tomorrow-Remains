import type Phaser from "phaser";
import { attributes, coins, goods, skills, skillIntro, skillDescription, skillName, type Level, type Mutation, type Attribute, type Good, type Skill } from "../config/build";
import { affinity, linked, links, linkIds, maxRank, paths, rankSymbols, rankText, resonance } from "../config/resonance";
import { drawDeck, type ChoiceCard } from "./ChoiceDeck";
import { buildSheet, value } from "./BuildSheet";
import { loadout } from "../upgrades/TrainingRun";
import { sceneKeys } from "../scenes/sceneKeys";
import type { RunState } from "../upgrades/RunState";

type Option = [string, (() => void)?, "accent"?];

export class BuildPanel {
  private box?: Phaser.GameObjects.Container;
  private last = -Infinity;
  constructor(
    private scene: Phaser.Scene,
    private run: RunState,
    private proceed: () => void,
    private readonly area?: { name: string; restHint?: string },
  ) {}
  hide() {
    this.box?.destroy();
    this.box = undefined;
  }
  private show(title: string, subtitle: string, items: Option[]) {
    this.hide();
    const scene = this.scene;
    const box = (this.box = scene.add.container(640, 360).setDepth(45).setScrollFactor(0));
    box.add(scene.add.rectangle(0, 0, 1280, 720, 0x061525, 0.83).setScrollFactor(0).setInteractive());
    const h = 156 + items.length * 57;
    box.add(scene.add.rectangle(0, 0, 770, h, 0x10283b).setStrokeStyle(2, 0x397388));
    const text = (y: number, s: string, size: number, color: string) =>
      scene.add
        .text(0, y, s, {
          fontFamily: "Microsoft YaHei",
          fontSize: size + "px",
          color,
          align: "center",
        })
        .setOrigin(0.5);
    box.add(text(-h / 2 + 36, title, 26, "#9affee"));
    box.add(text(-h / 2 + 87, subtitle, 15, "#bad9ea"));
    items.forEach(([name, fn, style], i) => {
      const y = -h / 2 + 144 + i * 57;
      const special = style === "accent";
      const fill = special ? 0x1c505b : fn ? 0x204765 : 0x192f42;
      const rect = scene.add.rectangle(0, y, 710, 47, fill);
      if (special) rect.setStrokeStyle(1.5, 0x77e2cf);
      let armed = false;
      if (fn)
        rect
          .setScrollFactor(0)
          .setInteractive({ useHandCursor: true })
          .on("pointerdown", (p: Phaser.Input.Pointer) => {
            armed = p.button === 0;
          })
          .on("pointerover", () => rect.setFillStyle(special ? 0x247678 : 0x146978))
          .on("pointerout", () => {
            armed = false;
            rect.setFillStyle(fill);
          })
          .on("pointerup", () => {
            if (!armed) return;
            armed = false;
            if (box !== this.box || scene.time.now - this.last < 240) return;
            this.last = scene.time.now;
            fn();
          });
      const caption = text(y, name, 17, special ? "#b6fff3" : fn ? "#f2ffff" : "#b3cadb");
      if (caption.width > 686) caption.setScale(686 / caption.width);
      box.add([rect, caption]);
    });
  }
  private summary() {
    const r = this.run;
    return (
      "生命 " +
      r.hp.state.current +
      "/" +
      r.hp.state.max +
      "    金币 " +
      r.gold +
      "     " +
      r.slots.map((s, i) => (i ? "E  " : "Q  ") + (s ? skillName(s) + " Lv." + s.level : "空")).join("      ")
    );
  }
  private describe(id: Skill, level: Level, mutation?: Mutation) {
    const cd = this.run.cooldown(id, level);
    return skillName({ id, mutation }) + " Lv." + level + "   " + skillDescription(id, level)
      + "    冷却 " + cd.toFixed(1) + "s";
  }
  private deck(title: string, subtitle: string, cards: ChoiceCard[], back?: () => void) {
    this.hide();
    const box = this.box = this.scene.add.container(640,360).setDepth(45).setScrollFactor(0);
    drawDeck(this.scene, box, title, subtitle, this.summary(), cards, fn => {
      if (box !== this.box || this.scene.time.now - this.last < 240) return;
      this.last = this.scene.time.now;
      fn();
    }, back);
  }

  select(item?: "chip" | "ticket") {
    const r = this.run, token = r.offerId;
    const opening = r.phase === "opening";
    const back = () => item ? this.shop() : this.reward();
    const cards: ChoiceCard[] = [];
    for (const id of r.choices) {
      const old = r.slots.find(s => s?.id === id);
      if (item === "chip" && (!old || old.level === 3)) continue;
      const commit = (slot?: number, mutation?: Mutation) => {
        const choice = { id, slot, mutation };
        if (item ? r.buy(token, item, choice) : r.choose(token, choice)) {
          if (opening) {
            this.hide();
            this.proceed();
          } else if (item) this.shop();
          else this.attune();
        }
      };
      const cancel: Option = ["返回", () => this.select(item)];
      const spec = skills[id], path = affinity[id], route = resonance[path];
      const cd = (lv: Level) => r.cooldown(id, lv).toFixed(1) + "s";
      const common = { icon: id, tone: path, name: spec.name };
      if (old?.level === 3) {
        cards.push({ ...common, tone: "mutation", label: "突变卡  /  Lv.3",
          body: spec.a[0] + "   或   " + spec.b[0], note: "分支二选一，替换前无法更改",
          action: "查看分支", select: () => this.deck("技能突变 · " + spec.name,
            "选择一个分支，替换技能前无法更改" + (item ? "    ·    确认后扣除 " + goods[item][1] + " 金币" : ""),
            (["a","b"] as const).map(key => ({
              ...common, tone: "mutation", name: spec[key][0], label: "分支 " + key.toUpperCase(),
              body: spec[key][1], note: spec.name + "  Lv.3    冷却 " + cd(3),
              action: "确认突变", select: () => commit(undefined,key),
            })), () => this.select(item)) });
      } else if (old) {
        const next = old.level === 1 ? 2 : 3;
        cards.push({ ...common, label: "升级    Lv." + old.level + " → Lv." + next,
          body: skillDescription(id,old.level) + "\n↓\n" + skillDescription(id,next),
          note: "冷却  " + cd(old.level) + (cd(old.level) === cd(next) ? "  不变" : "  →  " + cd(next)), action: "升至 Lv." + next, select: () => commit() });
      } else {
        const full = r.slots.every(Boolean);
        const gift = opening && r.openingGift;
        cards.push({ ...common, label: spec.tags.join("  /  ") + "    ·    Lv.1",
          body: skillIntro[id] + "\n" + skillDescription(id,1) + "\n冷却 " + cd(1),
          note: gift ? route.tiers[0][1] : full ? "替换满级技能可从 Lv.2 开始" : "装备至 " + (r.slots[0] ? "E" : "Q") + " 槽",
          action: gift ? "获得技能 + " + route.name + "Ⅰ" : full ? "选择替换栏位" : "获得技能",
          select: () => {
            if (!full) return commit();
            const replace: Option[] = r.slots.map((s, i) => {
              const key = i ? "E" : "Q";
              const from = this.describe(s!.id, s!.level, s!.mutation);
              const to = this.describe(id, s!.level === 3 ? 2 : 1);
              return ["替换 " + key + "   " + from, () =>
                this.show("确认替换 " + key, from + "\n换为 " + to, [
                  ["确认替换", () => commit(i)], cancel,
                ])];
            });
            this.show("选择替换栏位", this.describe(id,1) + "\n替换满级技能时，新技能从 Lv.2 开始", [...replace, cancel]);
          } });
      }
    }
    this.deck(opening ? "选择初始技能" : item ? "确认购买 · " + goods[item][1] + " 金币" : "选择技能",
      opening ? "免费携带一项技能和对应的共鸣出勤，换技能后共鸣保留" : "选择一张卡片，返回不会刷新候选",
      cards, opening ? undefined : back);
  }

  reward() {
    const r = this.run, token = r.offerId;
    const attrs: ChoiceCard[] = r.attrs.map(k => {
      const [name,n] = attributes[k];
      const before = r.stats.value[k], after = r.stats.preview({ [k]: n })[k];
      return { icon: "attribute", tone: "attribute", name, label: "常驻强化",
        body: value(k,before) + "  →  " + value(k,after),
        note: k === "hp" ? "立即恢复 " + n + " 点生命" : "本次出勤持续生效",
        action: "提升" + name, select: () => { if (r.choose(token,k)) this.attune(); } };
    });
    const offers = r.choices.map(id => {
      const slot = r.slots.find(s => s?.id === id);
      return skills[id].name + (slot?.level === 3 ? " · 突变" : slot ? " · 升级" : "");
    });
    this.deck("第 " + r.stage + " 阶段强化", (this.area?.name ?? "日曜广场") +
      "  ·  基础金币 +" + coins.clear + "    /    三选一后额外获得一次共鸣", [
      { icon: "wave", tone: "star", label: "技能卡", name: "技能构筑", body: offers.join("\n"),
        note: "获得、升级或突变一项技能", action: "查看技能", select: () => this.select() },
      { icon: "attribute", tone: "attribute", label: "属性卡", name: "基础强化",
        body: r.attrs.map(k => attributes[k][0] + "  +" + value(k, r.stats.preview({ [k]: attributes[k][1] })[k] - r.stats.value[k])).join("\n"),
        note: "选择一项属性永久提升至本局结束", action: "查看属性",
        select: () => this.deck("选择属性", "数值已计入上限", attrs, () => this.reward()) },
      { icon: "gold", tone: "gold", label: "补给金", name: "+" + coins.reward + " 金币",
        body: r.gold + "  →  " + (r.gold + coins.reward) + " 金币", note: "可在休息站购买补给",
        action: "领取金币", select: () => { if (r.choose(token,"gold")) this.attune(); } },
    ]);
  }

  private attune() {
    const r = this.run, token = r.offerId;
    this.deck("选择共鸣", "当前  " + (rankText(r.ranks) || "未激活") + "    /    两条路线达到 Ⅱ + Ⅰ 时自动联动",
      paths.map(path => {
        const spec = resonance[path], now = r.ranks[path];
        const rank = Math.min(now+1,maxRank);
        const [name,body] = spec.tiers[rank-1];
        const next = { ...r.ranks, [path]: rank };
        const extra = linkIds.filter(key => !linked(r.ranks,key) && linked(next,key));
        const note = extra.map(key => links[key].name + " · " + links[key].text).join("\n");
        return { icon: path, tone: path, rank, name, body, label: spec.name + " " + rankSymbols[rank] + "    /    " + spec.hint,
          note: note || (rank < maxRank ? "下一阶  ·  " + spec.tiers[rank][0] : "终阶共鸣"),
          action: now === maxRank ? "已满阶" : extra.length ? "激活联动 · " + extra.map(k => links[k].name).join(" + ") : "激活" + name,
          select: now === maxRank ? undefined : () => { if (!r.attune(token,path) || !r.depart(r.offerId)) return;
            this.hide();
            this.proceed(); } };
      }));
  }

  stats(back: () => void) {
    this.hide();
    this.box = buildSheet(this.scene,this.run,back);
  }

  private trial() {
    const owner = this.scene.scene;
    const data = { origin: owner.key, build: loadout(this.run) };
    owner.sleep();
    owner.launch(sceneKeys.game, { trial: data });
  }

  shop() {
    if (!this.area?.restHint || this.run.phase !== "shop" || this.run.canAttune) return;
    const r = this.run,
      token = r.offerId;
    const rows: Option[] = r.stock.map((item: Good) => {
      const [name, price] = goods[item];
      const reason = r.sold.has(item)
        ? "已售罄"
        : r.gold < price
          ? "余额不足"
          : r.available(item)
            ? "购买"
            : item === "chip"
              ? "技能已满级"
              : item === "cooling"
                ? "冷却已达上限"
                : "生命已满";
      return [
        name + "     " + price + " 金币    " + reason,
        r.available(item)
          ? () => {
              if (item === "chip" || item === "ticket") this.select(item);
              else if (r.buy(token, item)) this.shop();
            }
          : undefined,
      ];
    });
    const hint = [rankText(r.ranks), ...linkIds.filter(k => linked(r.ranks,k)).map(k => links[k].name)].join("    /    ");
    this.show(this.area?.restHint ? this.area.name : "整备商店",
      [this.summary(), hint, this.area?.restHint].filter(Boolean).join("\n"), [
      ...rows,
      ["刷新随机商品    " + coins.refresh + " 金币", r.gold >= coins.refresh ? () => {
        if (r.refresh(token)) this.shop();
      } : undefined],
      [
        "交换 Q / E",
        () => {
          r.swap();
          this.shop();
        },
      ],
      ["角色属性与共鸣", () => this.stats(() => this.shop())],
      ["携带构筑试招    ·    返回后保留商店和出勤进度", () => this.trial(), "accent"],
      [
        "关闭休息站",
        () => {
          if (r.closeShop(token)) {
            this.hide();
            this.proceed();
          }
        }, "accent",
      ],
    ]);
  }
}
