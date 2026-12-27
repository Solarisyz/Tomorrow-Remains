import type Phaser from "phaser";
import { attributes, skillDescription, skillName, skills, type Attribute } from "../config/build";
import { links, linkIds, linked, paths, rankSymbols, resonance, type Path } from "../config/resonance";
import { initial } from "../player/PlayerStats";
import type { RunState } from "../upgrades/RunState";
import { rankBudget, TrainingRun } from "../upgrades/TrainingRun";
import { label } from "./academyWidgets";

export const value = (k: Attribute, n: number) =>
  ["haste", "crit", "critical", "cdr"].includes(k) ? Math.round(n * 100) + "%" : String(Math.round(n));

export interface PracticeControls {
  reset(): void;
  tough: boolean;
}

function source(id: string) {
  if (id === "garden") return "出勤";
  if (id === "resonance") return "疾风";
  if (id === "boost") return "超载";
  if (id === "training") return "训练";
  const [,stage,phase] = id.split("/");
  if (phase === "reward" || phase === "shop") return stage + (phase === "shop" ? "商店" : "奖励");
  return id;
}

// 暂停、商店和训练共用详情页。只有独立的 TrainingRun 暴露编辑按钮。
export function buildSheet(scene: Phaser.Scene, run: RunState, close: () => void, editor?: PracticeControls) {
  const box = scene.add.container(0,0).setDepth(55).setScrollFactor(0);
  const practice = run instanceof TrainingRun && editor ? run : undefined;
  const rect = (x: number,y: number,w: number,h: number,fill: number,alpha = 1) => {
    const item = scene.add.rectangle(x,y,w,h,fill,alpha).setScrollFactor(0);
    box.add(item);
    return item;
  };
  const text = (x: number,y: number,msg: string,size: number,color = "#e9f8ff",max = 1120,bold = false) => {
    const t = label(scene,x,y,msg,size,color,bold).setOrigin(0,0.5).setScrollFactor(0);
    if (t.width > max) t.setScale(max/t.width);
    box.add(t);
    return t;
  };
  const button = (x: number,y: number,w: number,title: string,fn: () => void,enabled = true) => {
    const r = rect(x,y,w,w <= 40 ? 27 : 40, enabled ? 0x204761 : 0x162d40).setStrokeStyle(1,0x44728b);
    text(x,y,title,16,enabled ? "#affcff" : "#698391",w-4,true).setOrigin(0.5);
    if (!enabled) return;
    let armed = false;
    r.setInteractive({useHandCursor:true})
      .on("pointerover",() => r.setFillStyle(0x166677))
      .on("pointerout",() => { armed = false; r.setFillStyle(0x204761); })
      .on("pointerdown",(p: Phaser.Input.Pointer) => { armed = p.button === 0; })
      .on("pointerup",() => { if (armed) fn(); armed = false; });
  };
  function change(fn: () => void) {
    fn();
    editor?.reset();
    draw();
  }
  function controls(x: number,y: number,k: Attribute | Path) {
    if (!practice) return;
    for (const d of [-1,1] as const) {
      button(x + d*19,y,32,d === 1 ? "+" : "−",() => change(() => practice.adjust(k,d)),practice.canAdjust(k,d));
    }
  }
  function draw() {
    box.removeAll(true);
    rect(640,360,1280,720,0x04101e,0.85).setInteractive();
    rect(640,360,1140,650,0x0f2134).setStrokeStyle(1,0x51788f);
    text(105,79,practice ? "训练构筑" : "本局构筑",28,"#effcff",300,true);
    const info = practice ? "独立试招    /    共鸣 " + practice.spent + " / " + rankBudget + "    /    属性每项最多加 8 次"
      : "生命 " + run.hp.state.current + " / " + run.hp.state.max + "     护盾 " + run.shield + "     金币 " + run.gold;
    text(1172,79,info,16,"#a6e6ef").setOrigin(1,0.5);
    run.slots.forEach((s,i) => {
      const x = 105 + i*544;
      rect(x+262,157,524,80,0x183750);
      text(x+16,138,(i ? "E    " : "Q    ") + (s ? skillName(s) + "  Lv." + s.level : "空槽"),18,"#c4fcff",338,true);
      if (!s) return;
      const cd = run.cooldown(s.id, s.level);
      text(x+508,138,"冷却 " + cd.toFixed(1) + "s",15,"#add6eb").setOrigin(1,0.5);
      text(x+16,172,skillDescription(s.id,s.level) + (s.mutation ? "  ·  " + skills[s.id][s.mutation][1] : ""),15,"#d5e8f6",490);
    });
    const fixed = run.stats.permanent(), mods = run.stats.modifiers();
    const columns = [117,222,299,376,452];
    ["属性","基础","常驻","当前","修正来源"].forEach((s,i) => text(columns[i],230,s,14,"#85c3d7"));
    (Object.keys(attributes) as Attribute[]).forEach((k,i) => {
      const y = 266 + i*39;
      if (!(i%2)) rect(367,y,524,37,0x152e43);
      text(columns[0],y,attributes[k][0],16);
      [initial[k],fixed[k],run.stats.value[k]].forEach((n,j) =>
        text(columns[j+1],y,value(k,n),16,j === 2 ? "#8cfddd" : "#bed9ed",67));
      const changes = mods.filter(m => m.add[k] || m.ratio[k]).map(m => source(m.id));
      text(columns[4],y,changes.join(" · ") || "—",13,"#b4cbde",practice ? 94 : 165);
      controls(588,y,k);
    });
    text(655,230,"共鸣路线     /     悬停阶位名查看效果",15,"#85c3d7");
    paths.forEach((path,i) => {
      const y = 267 + i*74, rank = run.ranks[path], route = resonance[path];
      const ink = "#" + route.color.toString(16);
      rect(912,y+13,520,67,0x142c41);
      rect(652,y+13,3,65,route.color,rank ? 1 : 0.4);
      text(665,y,route.name + " " + rankSymbols[rank],16,ink,85,true);
      const main = route.tiers[Math.max(0,rank-1)][1];
      const description = text(665,y+28,main,14,rank ? "#e1edf5" : "#8ca4b5",495);
      route.tiers.forEach(([name,body],n) => {
        const x = 759+n*82;
        const item = text(x,y,rankSymbols[n+1] + " " + name,14,rank > n ? ink : "#8299ad",77);
        const show = (s: string) => description.setText(s).setScale(Math.min(1,495/description.width));
        item.setInteractive().on("pointerover",() => show(body)).on("pointerout",() => show(main));
      });
      controls(1130,y,path);
    });
    text(655,480,"联动     /     两条路线合计至少三阶，各至少一阶",15,"#85c3d7");
    linkIds.forEach((id,i) => {
      const link = links[id], ink = linked(run.ranks,id) ? "#ffe19c" : "#92a9ba";
      text(655,510 + i*26,(linked(run.ranks,id) ? "◆ " : "◇ ") + link.name + "  " +
        link.pair.map(p => resonance[p].name).join("+") + "   " + link.text,14,ink,516);
    });
    text(108,580,"普攻加成 " + Math.round(run.stats.value.normal*100) + "%    技能加成 " +
      Math.round(run.stats.value.skill*100) + "%    通用增伤 " + Math.round(run.stats.value.bonus*100) + "%",14,"#b0ccdc");
    if (practice && editor) {
      button(202,635,196,editor.tough ? "木桩耐久  100000" : "木桩耐久  1000",() => change(() => { editor.tough = !editor.tough; }));
      button(400,635,158,"还原入场构筑",() => change(() => practice.restore()));
      button(596,635,192,"暴击  ·  " + practice.rollMode, () => change(() => practice.cycleRollMode()));
      text(715,635,"调整会重置木桩、冷却与统计",14,"#a7c0d0",247);
    }
    button(1080,635,184,practice ? "继续试招  ·  B" : "返回",close);
  }
  draw();
  return box;
}
