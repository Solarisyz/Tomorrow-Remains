import type Phaser from "phaser";
import { bind, icon, slash, stripes, blue, orange, crane } from "./Skyline";
import type { Skill } from "../config/build";
import { resonance, type Path } from "../config/resonance";

type Ink = Phaser.GameObjects.Graphics;
type Motif = Path | Skill | "gold" | "attribute";
type Tone = Path | "gold" | "attribute" | "mutation";

export type ChoiceCard = {
  tone: Tone;
  icon: Motif;
  label: string;
  name: string;
  body: string;
  note: string;
  action: string;
  select?: () => void;
  rank?: number;
};

const tones = { ...resonance, gold: { color: 0xffd472 }, attribute: { color: 0x75f3b3 }, mutation: { color: 0xf0a3ff } };
const css = (color: number) => "#" + color.toString(16).padStart(6, "0");
const tau = Math.PI * 2;

// 图案在局部坐标绘制，卡面、战斗特效与路线共用识别色。
export function emblem(g: Ink, motif: Path | "attribute", color: number) {
  const pale = 0xf2fbff;
  const line = (x: number, y: number, a: number, b: number, width = 2) =>
    g.lineStyle(width, color).lineBetween(x, y, a, b);
  const gem = (x: number, y: number, w: number, h: number) => {
    g.fillStyle(pale).fillTriangle(x, y - h, x, y + h, x - w, y)
      .fillStyle(color).fillTriangle(x, y - h, x, y + h, x + w, y);
  };
  g.fillStyle(color, 0.05).fillCircle(0, 0, 59).lineStyle(1, color, 0.32).strokeCircle(0, 0, 53);
  for (let i = 0; i < 24; i++) {
    const a = tau * i / 24, x = Math.cos(a), y = Math.sin(a);
    const r = i % 6 ? 56 : 63;
    g.lineStyle(1.5, color, i % 6 ? 0.45 : 1).lineBetween(x * 51, y * 51, x * r, y * r);
  }
  if (motif === "blade") {
    gem(0, -10, 8, 32);
    line(-19, 10, 0, 18, 4); line(0, 18, 19, 10, 4);
    line(0, 15, 0, 34, 5);
    gem(0, 34, 5, 6);
    for (const sign of [-1, 1]) {
      line(13 * sign, 2, 26 * sign, -21, 3);
      line(21 * sign, 3, 34 * sign, -10);
    }
  } else if (motif === "star") {
    for (let i = 0; i < 4; i++) {
      const x = Math.cos(i * tau / 4), y = Math.sin(i * tau / 4);
      g.fillStyle(color).fillTriangle(42*x, 42*y, -9*y, 9*x, 9*y, -9*x);
      gem(21*(x-y), 21*(x+y), 3, 6);
    }
    gem(0, 0, 8, 16);
  } else if (motif === "shade") {
    for (let i = 0; i < 3; i++) {
      const x = i * 16 - 24, y = i * 7 - 7;
      g.fillStyle(i === 2 ? pale : color, 0.5 + i * 0.24)
        .fillTriangle(x-12, y+25, x+25, y-26, x+12, y+4)
        .fillTriangle(x-12, y+25, x+12, y+4, x-2, y+27);
    }
    gem(-20, -25, 5, 10);
  } else {
    const points = [[0,-36],[29,-22],[25,13],[0,36],[-25,13],[-29,-22]];
    g.lineStyle(3, color).strokePoints(points.map(([x,y]) => ({x,y})), true);
    line(-14, -2, 14, -2, 7);
    line(0,-16,0,12,7);
  }
}

function wrap(text: string, limit: number) {
  return text.split("\n").map(paragraph => {
    let value = "", width = 0;
    for (const token of paragraph.match(/[a-zA-Z0-9.+%×−/]+|./gu) ?? []) {
      const size = /^[\x00-\x7F]/.test(token) ? token.length * 0.56 : 1;
      if (width + size > limit && !/^[，。、）]/.test(token)) {
        value += "\n";
        width = 0;
      }
      width += size;
      value += token;
    }
    return value;
  }).join("\n");
}

export function drawDeck(
  scene: Phaser.Scene, box: Phaser.GameObjects.Container, title: string, subtitle: string,
  cards: ChoiceCard[], accept: (fn: () => void) => void, back?: () => void,
) {
  const text = (x: number, y: number, msg: string, size: number, color: string, bold = false) =>
    scene.add.text(x, y, msg, {
      fontFamily: "Segoe UI, Microsoft YaHei, sans-serif", fontSize: size + "px", color,
      fontStyle: bold ? "bold" : "normal", align: "center", lineSpacing: 5, resolution: 2,
    }).setOrigin(0.5);
  const panel = scene.add.graphics().fillStyle(0x082574,1).fillRect(-640,-360,1280,720);
  panel.fillStyle(blue).fillRect(-640,-360,1280,129);
  if (back) panel.fillRect(-640,236,1280,124);
  crane(panel,-233,-290,1.2);
  stripes(panel,212,-306,34,orange);
  box.add([scene.add.rectangle(0,0,1280,720,0x041122,0.35).setInteractive().setScrollFactor(0), panel,
    text(0,-298,title,32,"#f2fcff",true), text(0,-255,subtitle,17,"#f1f8ff")]);
  slash(box,-220,-275,402);
  cards.forEach((card, i) => {
    const x = (i - (cards.length-1)/2) * 346;
    const color = tones[card.tone].color;
    const ink = css(color);
    const pad = scene.add.rectangle(0,0,322,430,0x082776).setStrokeStyle(1,color,0.66);
    const border = scene.add.graphics();
    border.fillStyle(color, 0.055).fillRect(-160,-214,320,184)
      .fillStyle(color).fillRect(-35,-215,70,3);
    for (const s of [-1, 1]) {
      border.fillTriangle(s*160,-214,s*143,-214,s*160,-197)
        .lineStyle(1, color, 0.4).lineBetween(s*138,-30,s*24,-30)
        .lineBetween(s*138,95,s*12,95);
    }
    const seal = scene.add.container(0,-105);
    if (card.icon !== "attribute" && card.icon !== "blade" && card.icon !== "star" && card.icon !== "shade") {
      seal.add(icon(scene,card.icon === "gold" ? "coin" : card.icon,0,0,136));
    } else {
      const mark = scene.add.graphics();
      emblem(mark,card.icon,color);
      seal.add(mark);
    }
    const action = scene.add.rectangle(0,174,274,46,color,0.13).setStrokeStyle(1,color,0.6);
    const caption = text(0,174,card.action,17,ink,true);
    const body = text(0,52,wrap(card.body, 15),17,"#eff9ff");
    const note = text(0,123,wrap(card.note, 18),14,ink);
    for (const [label, h] of [[body,76],[note,48]] as const) {
      label.setScale(Math.min(1, 282 / label.width, h / label.height));
    }
    const cardY = back ? 4 : 36;
    const root = scene.add.container(x, cardY, [pad,border,seal,text(0,-188,card.label,15,ink,true),
      text(0,-4,card.name,25,"#ffffff",true),body,note,action,caption]).setScrollFactor(0);
    if (card.rank) {
      for (let j=0; j<4; j++) {
        const px = (j-1.5)*11;
        border.fillStyle(color, j<card.rank ? 1 : 0.2)
          .fillTriangle(px,-35,px-4,-30,px+4,-30).fillTriangle(px,-25,px-4,-30,px+4,-30);
      }
    }
    box.add(root);
    if (card.tone === "mutation") slash(root,-140,104,265,color);
    const select = card.select;
    if (select) bind(pad, () => accept(select), over => {
      root.y = cardY - (over ? 7 : 0);
      pad.setStrokeStyle(over ? 2 : 1,color,over ? 1 : 0.66).setFillStyle(over ? 0x1649b1 : 0x082776);
      action.setFillStyle(color,over ? 1 : 0.13);
      caption.setColor(over ? "#081a2e" : ink);
    });
    else root.setAlpha(0.55);
  });
  if (back) {
    const rect = scene.add.rectangle(0,312,164,40,0x1240a1);
    box.add([rect, text(0,312,"返回",16,"#e2fcff")]);
    bind(rect, () => accept(back), over => rect.setFillStyle(over ? orange : 0x1240a1));
  }
}
