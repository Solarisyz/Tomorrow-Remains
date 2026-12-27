import type Phaser from "phaser";
import { coins, goods, type Good } from "../config/build";
import { offerLabel } from "./hudState";
import { rankText } from "../config/resonance";
import type { RunState } from "../upgrades/RunState";
import { action, barcode, bind, blue, crane, icon, ink, navy, orange, plate, slash, snow, stripes, type, white } from "./Skyline";

interface Counter {
  title: string;
  summary: string;
  notice: string;
  exitLabel: string;
  buy(item: Good): void;
  refresh(): void;
  swap(): void;
  stats(): void;
  trial(): void;
  leave(): void;
}

export function drawShop(scene: Phaser.Scene, box: Phaser.GameObjects.Container, run: RunState, counter: Counter) {
  const g = scene.add.graphics();
  g.fillStyle(blue).fillTriangle(0,0,590,0,0,600);
  stripes(g,1122,528,192,orange);
  g.fillStyle(navy).fillRoundedRect(83,65,1114,602,24)
    .fillStyle(white).fillRoundedRect(83,57,1114,602,24)
    .fillStyle(0xdceaff).fillRoundedRect(102,141,1076,366,14);
  crane(g,151,99,1.35,blue);
  stripes(g,358,85,30);
  plate(g,1071,99,163,43,blue);
  box.add([scene.add.rectangle(640,360,1280,720,0x092471,1).setInteractive().setScrollFactor(0),g,
    type(scene,196,98,counter.title,32,ink,true).setOrigin(0,.5),
    type(scene,697,99,counter.summary,17,ink),icon(scene,"coin",1026,99,36),
    type(scene,1088,99,String(run.gold),26,snow,true),
    type(scene,121,537,rankText(run.ranks) || "尚未获得共鸣",17,ink).setOrigin(0,.5),
    type(scene,1160,537,counter.notice,16,ink).setOrigin(1,.5)]);
  run.stock.forEach((item,i) => {
    const x = 640 + (i-(run.stock.length-1)/2)*264;
    const [description, price] = goods[item];
    const [name, effect] = description.split(" · ");
    const enabled = run.available(item);
    const pad = scene.add.rectangle(0,0,246,328,white).setStrokeStyle(2,0xa5c3fc);
    const print = scene.add.graphics();
    print.fillStyle(blue).fillTriangle(-122,-163,-88,-163,-122,-129);
    barcode(print,-84,136,14);
    const picture = icon(scene,item,0,-80,146);
    const button = scene.add.graphics();
    const card = scene.add.container(x,324,[pad,print,picture,type(scene,0,12,name,22,ink),
      type(scene,0,47,effect ?? "抽取一次技能",16,ink),button,icon(scene,"coin",-74,96,30),
      type(scene,-41,96,String(price),20,snow,true),type(scene,40,96,offerLabel(run,item),15)]);
    box.add(card);
    const hover = (over: boolean) => {
      card.y = over ? 317 : 324;
      plate(button.clear(),0,96,208,44,enabled ? over ? orange : blue : 0x657da5);
      pad.setStrokeStyle(over ? 3 : 2,over ? orange : 0xa5c3fc);
    };
    hover(false);
    if (enabled) bind(pad,()=>counter.buy(item),hover);
    else picture.setAlpha(.48);
  });
  box.add([
    action(scene,218,602,196,"刷新商品  "+coins.refresh+" 金币",run.gold >= coins.refresh ? counter.refresh : undefined),
    action(scene,421,602,162,"交换 Q / E",counter.swap),
    action(scene,615,602,182,"角色属性与共鸣",counter.stats),
    action(scene,820,602,184,"携带构筑试招",counter.trial),
    action(scene,1050,602,222,counter.exitLabel,counter.leave,"orange"),
  ]);
  slash(box,111,121,228);
}
