import type Phaser from "phaser";
import type { Good, Skill } from "../config/build";
import { storyTextures, textures } from "../core/assets";

type Ink = Phaser.GameObjects.Graphics;
export const blue = 0x0645c7, navy = 0x082574, orange = 0xff8300, white = 0xffffff;
export const ink = "#0a308e", snow = "#ffffff";
export const frames = {
  dash: 0, spin: 1, wave: 2, boost: 3, shield: 4, gravity: 5, counter: 6, thunder: 7,
  small: 8, large: 9, attack: 10, life: 11, cooling: 12, chip: 13, ticket: 14, coin: 15,
} satisfies Record<Skill | Good | "coin", number>;

// HUD 小图在启动时一次性缩采样，避免 1K 立绘直接采到几十像素时产生锯齿。
export function registerSkyline(manager: Phaser.Textures.TextureManager) {
  const sheet = manager.createCanvas(textures.skyline, 4*144, 4*144+78);
  if (!sheet) throw Error("无法创建航线界面图集");
  const ctx = sheet.context;
  ctx.imageSmoothingQuality = "high";
  const source = manager.get(textures.skylineSource).getSourceImage() as HTMLImageElement;
  ctx.drawImage(source,0,0,576,576);
  for (const frame of Object.values(frames)) sheet.add(frame,0,(frame%4)*144,Math.floor(frame/4)*144,144,144);
  const rin = manager.get(storyTextures.portraits.rin).getSourceImage() as HTMLImageElement;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(22,576);
  ctx.lineTo(98,576);
  ctx.lineTo(76,654);
  ctx.lineTo(0,654);
  ctx.clip();
  ctx.drawImage(rin,145,85,850,677,0,576,98,78);
  ctx.restore();
  sheet.add("rin",0,0,576,98,78);
  sheet.refresh();
  manager.remove(textures.skylineSource);
}

export function icon(scene: Phaser.Scene, key: keyof typeof frames, x: number, y: number, size: number) {
  return scene.add.image(x, y, textures.skyline, frames[key]).setDisplaySize(size, size);
}

export function type(scene: Phaser.Scene, x: number, y: number, value: string, size: number, color = snow, italic = false) {
  return scene.add.text(x, y, value, {
    fontFamily: 'Arial, "Microsoft YaHei", sans-serif', fontSize: size, fontStyle: italic ? "bold italic" : "bold",
    color, padding: { left: 2, right: italic ? Math.ceil(size / 4) : 2 }, resolution: 2,
  }).setOrigin(0.5);
}

// 削角的航线标牌。传入中心坐标，斜边随牌高变化。
export function plate(g: Ink, x: number, y: number, w: number, h: number, color: number, edge = 0, skew = 0.28) {
  const d = h * skew / 2;
  const pts = [[-w/2+d+5,-h/2],[w/2+d-3,-h/2],[w/2+d,-h/2+4],
    [w/2-d,h/2-4],[w/2-d-5,h/2],[-w/2-d+3,h/2],[-w/2-d,h/2-4],[-w/2+d,-h/2+4]]
    .map(([a,b]) => ({ x: x+a, y: y+b }));
  g.fillStyle(color).fillPoints(pts, true);
  if (edge) g.lineStyle(2, edge).strokePoints(pts, true);
  return g;
}

export function stripes(g: Ink, x: number, y: number, h: number, color = orange, count = 3) {
  for (let i = 0; i < count; i++) {
    const a = x + i * h * 0.48;
    g.fillStyle(color).fillPoints([{x:a,y},{x:a+h*.32,y},{x:a-h*.16,y:y+h},{x:a-h*.48,y:y+h}],true);
  }
}

export function crane(g: Ink, x: number, y: number, scale: number, color = white) {
  const tri = (a: number,b: number,c: number,d: number,e: number,f: number,alpha = 1) =>
    g.fillStyle(color,alpha).fillTriangle(x+a*scale,y+b*scale,x+c*scale,y+d*scale,x+e*scale,y+f*scale);
  tri(-26,-12, 2,1, -7,10);
  tri(-13,14, 22,-17, 7,8, .92);
  tri(-12,14, 8,9, -2,14);
  tri(-16,12, -9,3, -10,9);
}

export function barcode(g: Ink, x: number, y: number, height: number, color = blue) {
  for (let i = 0; i < 30; i++) {
    const width = 1 + (i*i + i*3) % 5;
    g.fillStyle(color).fillRect(x, y, width, height);
    x += width + (i%3 ? 2 : 4);
  }
}

// 漫画速度线单独播放，不移动命中区域。暂停时场景补间被冻结，使用场景更新驱动并随图形销毁解绑。
export function slash(parent: Phaser.GameObjects.Container, x: number, y: number, width: number, color = orange) {
  const scene = parent.scene;
  const g = scene.add.graphics().setPosition(x-width*.35, y).setAngle(-9);
  for (let i = 0; i < 5; i++) {
    const left = (i%3)*width*.1, top = i*7-14;
    g.fillStyle(i%2 ? white : color).fillTriangle(left,top,left+width*(1-i*.09),top-2,left+width*.18,top+6);
  }
  parent.add(g);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 12; i++) {
      g.fillStyle(color,.75).fillCircle(i*width*.032, row*5+16,2-row*.45);
    }
  }
  let elapsed = 0;
  const tick = (_time: number, delta: number) => {
    elapsed += delta;
    const t = Math.min(1,elapsed/300);
    g.x = x + width*(.26 - .61*(1-t)**3);
    g.alpha = 1-t*t;
    if (t === 1) g.destroy();
  };
  scene.events.on("update",tick);
  g.once("destroy",() => scene.events.off("update",tick));
}

// 只占用顶部一角，避免切入画面遮住角色与攻击预警。
export function cutIn(scene: Phaser.Scene, title: string) {
  const g = scene.add.graphics();
  plate(g,0,4,254,52,navy);
  plate(g,0,0,254,52,blue,white);
  stripes(g,95,-18,36);
  const eyes = scene.add.image(-85,71,storyTextures.portraits.rin).setScale(.25);
  eyes.setCrop(439,335,370,164);
  const group = scene.add.container(-160,144,[g,eyes])
    .setDepth(29).setScrollFactor(0).setAngle(-5);
  slash(group,-92,34,170);
  group.add(type(scene,35,0,title,20,snow,true).setStroke("#082574",2));
  scene.tweens.add({targets:group,x:143,duration:130,ease:"Cubic.Out",hold:325,yoyo:true,
    onComplete: () => group.destroy()});
}

export function bind(rect: Phaser.GameObjects.Rectangle, click: () => void, hover: (over: boolean) => void) {
  let armed = false;
  rect.setScrollFactor(0).setInteractive({useHandCursor:true})
    .on("pointerover", () => hover(true))
    .on("pointerout", () => { armed = false; hover(false); })
    .on("pointerdown", (p: Phaser.Input.Pointer) => { armed = p.button === 0; })
    .on("pointerup", (p: Phaser.Input.Pointer) => {
      const accept = armed && p.button === 0;
      armed = false;
      if (accept) click();
    });
}

export function action(scene: Phaser.Scene, x: number, y: number, w: number, title: string,
  click?: () => void, variant: "white" | "blue" | "orange" = "blue", h = 48) {
  const g = scene.add.graphics();
  const hit = scene.add.rectangle(0,0,w,h,white,0);
  const caption = type(scene,0,0,title,h >= 54 ? 21 : 17);
  caption.setScale(Math.min(1,(w-40)/caption.width));
  const root = scene.add.container(x,y,[hit,g,caption]).setScrollFactor(0);
  const draw = (over: boolean) => {
    const light = variant === "white" && !over;
    g.clear();
    plate(g,0,3,w,h,navy);
    plate(g,0,0,w,h,light ? white : over ? 0x1466f5 : variant === "orange" ? orange : blue,white);
    caption.setColor(light ? ink : snow).setX(over ? -5 : 0);
    if (over) stripes(g,w/2-25,-8,16,white,2);
  };
  draw(false);
  if (click) bind(hit,click,over => {
    draw(over);
    if (over && w > 200) slash(root,-w*.41,h*.35,Math.min(108,w*.36));
  });
  else root.setAlpha(.5);
  return root;
}

export type TicketOption = [string, () => void];

export function ticket(scene: Phaser.Scene, title: string, subtitle: string, options: TicketOption[]) {
  const box = scene.add.container(0,0).setDepth(40).setScrollFactor(0);
  const h = 162 + options.length * 62, y = 360 - h/2;
  const bg = scene.add.rectangle(640,360,1280,720,0x031643,.68).setScrollFactor(0).setInteractive();
  const g = scene.add.graphics();
  g.fillStyle(navy).fillRoundedRect(340,y+7,600,h,18)
    .fillStyle(white).fillRoundedRect(340,y,600,h,18)
    .fillStyle(blue).fillRoundedRect(340,y,600,75,{tl:18,tr:18,bl:0,br:0})
    .fillStyle(orange).fillRoundedRect(844,y,96,75,{tl:0,tr:18,bl:0,br:0});
  crane(g,393,y+38,1);
  crane(g,893,y+38,.82);
  stripes(g,768,y+24,27,white);
  for (let i = 84; i < h-8; i+=11) g.fillStyle(0x94b4ee).fillRect(844,y+i,2,6);
  const code = scene.add.graphics().setPosition(907,y+107).setAngle(90);
  barcode(code,0,0,31);
  if (h < 320) code.setScale(.64,1);
  const hint = type(scene,590,y+106,subtitle,15,ink);
  hint.setScale(Math.min(1,470/hint.width));
  box.add([bg,g,code,type(scene,436,y+37,title,29).setOrigin(0,.5),hint,
    type(scene,891,y+h-34,"TR",22,ink,true)]);
  options.forEach(([name,fn],i) => box.add(action(scene,590,y+163+i*62,425,name,fn,i ? "blue" : "orange")));
  slash(box,374,y+78,198);
  return box;
}

export function route(scene: Phaser.Scene, name: string, section: string) {
  const root = scene.add.container(640,45).setScrollFactor(0).setDepth(20);
  const g = scene.add.graphics();
  plate(g,0,-10,342,40,blue,white);
  crane(g,-140,-10,.63);
  stripes(g,179,-30,40,blue,2);
  const map = type(scene,14,-10,section.replace(/\s+/g," ")+"   /   "+name,18);
  map.setScale(Math.min(1,258/map.width));
  plate(g,0,26,264,30,white,blue);
  stripes(g,-111,19,14);
  const status = type(scene,10,26,"",15,ink);
  root.add([g,map,status]);
  scene.tweens.add({targets:root,scale:0.88,y:41,delay:2200,duration:270,ease:"Cubic.Out"});
  return (s: string) => {
    if (s === status.text) return;
    status.setText(s).setScale(Math.min(1,216/status.width));
  };
}
