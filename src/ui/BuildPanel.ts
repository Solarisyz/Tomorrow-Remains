import type Phaser from "phaser";
import { attributes, coins, goods, skills, type Attribute, type Good, type Skill } from "../config/build";
import { initial } from "../player/PlayerStats";
import type { RunState } from "../upgrades/RunState";

type Option = [string, (() => void)?];
type BuildContext = { kind: "garden"; name: string; last: boolean } | { kind: "rest"; title: string; afterClose: string };
const value = (k: Attribute, n: number) =>
  ["haste", "crit", "critical", "cdr"].includes(k) ? Math.round(n * 100) + "%" : String(Math.round(n));

export class BuildPanel {
  private box?: Phaser.GameObjects.Container;
  private last = -Infinity;
  constructor(
    private scene: Phaser.Scene,
    private run: RunState,
    private proceed: () => void,
    private readonly context?: BuildContext,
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
    items.forEach(([name, fn], i) => {
      const y = -h / 2 + 144 + i * 57;
      const rect = scene.add.rectangle(0, y, 710, 47, fn ? 0x204765 : 0x192f42);
      let armed = false;
      if (fn)
        rect
          .setScrollFactor(0)
          .setInteractive({ useHandCursor: true })
          .on("pointerdown", () => {
            armed = true;
          })
          .on("pointerover", () => rect.setFillStyle(0x146978))
          .on("pointerout", () => {
            armed = false;
            rect.setFillStyle(0x204765);
          })
          .on("pointerup", () => {
            if (!armed) return;
            armed = false;
            if (box !== this.box || scene.time.now - this.last < 240) return;
            this.last = scene.time.now;
            fn();
          });
      const caption = text(y, name, 17, fn ? "#f2ffff" : "#b3cadb");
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
      r.slots.map((s, i) => (i ? "E  " : "Q  ") + (s ? skills[s.id].name + " Lv." + s.level : "空")).join("      ")
    );
  }
  private describe(id: Skill, level: number) {
    const s = skills[id];
    return (
      s.name +
      " Lv." +
      level +
      "   " +
      s.description[level - 1] +
      "    冷却 " +
      (s.cd[level - 1] * (1 - this.run.stats.value.cdr)).toFixed(1) +
      "s"
    );
  }
  select(item?: "chip" | "ticket") {
    const r = this.run,
      token = r.offerId;
    const back = () => (item ? this.shop() : this.reward());
    const cards: Option[] = [];
    for (const id of r.choices) {
      const upgrade = r.slots.some((s) => s?.id === id);
      if (item === "chip" && !upgrade) continue;
      const label = upgrade ? this.describe(id, 1) + "  →  " + this.describe(id, 2) : this.describe(id, 1);
      const commit = (slot?: number) => {
        if (item ? r.buy(token, item, { id, slot }) : r.choose(token, { id, slot })) {
          if (r.phase === "battle") {
            this.hide();
            this.proceed();
          } else this.shop();
        }
      };
      cards.push([
        (upgrade ? "升级   " : "获得   ") + label,
        () => {
          if (!upgrade && r.slots.every(Boolean)) {
            const replace: Option[] = r.slots.map((s, i) => [
              "替换 " + (i ? "E" : "Q") + "   " + this.describe(s!.id, s!.level),
              () => {
                this.show("确认替换 " + (i ? "E" : "Q"), this.describe(s!.id, s!.level) + "\n换为 " + label, [
                  ["确认替换", () => commit(i)],
                  ["返回", () => this.select(item)],
                ]);
              },
            ]);
            this.show("选择替换栏位", label, [...replace, ["返回", () => this.select(item)]]);
          } else commit();
        },
      ]);
    }
    if (r.phase !== "opening") cards.push(["返回", back]);
    this.show(
      r.phase === "opening" ? "选择初始技能 · 免费" : item ? "确认购买 · " + goods[item][1] + " 金币" : "选择技能",
      this.summary(),
      cards,
    );
  }
  reward() {
    const r = this.run,
      token = r.offerId;
    const attrs: Option[] = r.attrs.map((k) => {
      const [name, n] = attributes[k];
      return [
        name +
          "   " +
          value(k, r.stats.value[k]) +
          " → " +
          value(k, r.stats.preview({ [k]: n })[k]) +
          (k === "hp" ? "   恢复 25" : ""),
        () => {
          if (r.choose(token, k)) this.shop();
        },
      ];
    });
    this.show(
      (this.context?.kind === "garden" ? "发现共鸣残响 · " + this.context.name : "日曜广场已清理") + "  ·  基础金币 +" + coins.clear,
      this.summary() + "\n选择一类奖励，进入子页后可以返回",
      [
        ["技能     " + r.choices.map((id) => skills[id].name).join(" / "), () => this.select()],
        [
          "属性     " + r.attrs.map((k) => attributes[k][0]).join(" / "),
          () => this.show("选择属性", this.summary(), [...attrs, ["返回", () => this.reward()]]),
        ],
        [
          "领取金币     +" + coins.reward,
          () => {
            if (r.choose(token, "gold")) this.shop();
          },
        ],
      ],
    );
  }
  stats(back: () => void) {
    const r = this.run;
    const fixed = r.stats.permanent();
    const rows = (Object.keys(attributes) as Attribute[]).map((k) =>
      [attributes[k][0], value(k, initial[k]), value(k, fixed[k]), value(k, r.stats.value[k])].join("       "),
    );
    this.show("角色属性", "基础 → 常驻强化后 → 当前值\n" + this.summary(), [
      ...rows.map<Option>((s) => [s]),
      ["返回", back],
    ]);
  }
  shop() {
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
    const rest = this.context?.kind === "rest" ? this.context : undefined;
    const garden = this.context?.kind === "garden" ? this.context : undefined;
    const hint = rest ? rest.afterClose + " · Esc 关闭"
      : garden ? "整备结束后前往发光出口。当前角色状态会带入下一区域。"
      : "可携带构筑重战日曜广场以测试跨关继承。";
    const exitLabel = rest ? `关闭${rest.title}`
      : garden ? (garden.last ? "开启教学楼通路" : "开启区域出口")
      : r.stage < 4 ? "携带构筑重战广场 · 验证模式" : "完成验证 · 返回菜单（Boss 尚未开放）";
    this.show(rest?.title ?? "整备商店", this.summary() + "\n" + hint, [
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
      ["角色属性", () => this.stats(() => this.shop())],
      [
        exitLabel,
        () => {
          if (rest ? r.closeShop(token) : r.depart(token, { preserveEffects: Boolean(garden) })) {
            this.hide();
            this.proceed();
          }
        },
      ],
    ]);
  }
}
