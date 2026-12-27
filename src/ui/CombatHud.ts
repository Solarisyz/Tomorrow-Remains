import type Phaser from "phaser";
import type { CombatController } from "../combat/CombatController";
import { actionDisplay, seconds, slotDisplay } from "./hudState";
import { skills } from "../config/build";
import { paths, rankSymbols, resonance } from "../config/resonance";
import { textures } from "../core/assets";
import { blue, cutIn, frames, icon, ink, navy, orange, plate, slash, snow, stripes, type, white } from "./Skyline";
import { emblem } from "./ChoiceDeck";

type Slot = CombatController["skills"]["snapshot"][number];

function socket(scene: Phaser.Scene, index: number) {
  const x = index * 105;
  const bg = scene.add.graphics();
  plate(bg,0,3,91,78,navy);
  plate(bg,0,0,91,78,blue,white);
  const image = icon(scene,"wave",0,-6,61);
  const mask = scene.add.graphics();
  const key = scene.add.graphics();
  plate(key,-32,-26,25,23,white);
  const label = type(scene,0,26,"",12);
  const timer = type(scene,0,-4,"",20,snow,true).setStroke("#09205f",3);
  const count = type(scene,33,-26,"",14,"#fff691").setStroke("#082574",3);
  const root = scene.add.container(x,0,[bg,image,mask,key,type(scene,-32,-26,index ? "E" : "Q",16,ink,true),label,timer,count]);
  let previous: Slot;
  return {
    root,
    update(slot: Slot, available: boolean) {
      const {cooling,dim,text} = slotDisplay(slot,available);
      mask.clear();
      timer.setText(text);
      image.setVisible(!!slot);
      label.setText(slot ? (slot.mutation ? skills[slot.id][slot.mutation][0] : skills[slot.id].name) + " L" + slot.level : "空槽");
      count.setText(slot?.charges === undefined ? "" : "×" + slot.charges);
      if (!slot) {
        root.setAlpha(.68);
      } else {
        if (previous?.id !== slot.id) image.setFrame(frames[slot.id]);
        root.setAlpha(1);
        image.setAlpha(dim ? .38 : 1);
        if (slot.remaining) {
          const start = -Math.PI / 2;
          mask.lineStyle(4,0x4fffff).beginPath().arc(0,-6,27,start,start+Math.PI*2*(1-slot.progress)).strokePath();
          if (cooling) mask.fillStyle(navy,.48).fillCircle(0,-6,24);
        }
        const fontSize = cooling ? 20 : 14;
        if (timer.style.fontSize !== fontSize+"px") timer.setFontSize(fontSize);
        timer.setY(!cooling && slot.remaining && available ? 8 : -5);
        if (previous?.id === slot.id && previous.remaining &&
          (!slot.remaining || (slot.charges ?? 0) > (previous.charges ?? 0))) slash(root,-16,-5,83,0x68faff);
      }
      previous = slot;
    },
  };
}

export class CombatHud {
  private readonly slots;
  private readonly dash;
  private readonly wing;
  private readonly tags;
  private readonly bar;
  private readonly health;
  private readonly shield;
  private readonly shieldValue;
  private readonly shieldBar;
  private readonly shieldTime;
  private readonly money;
  private readonly hint;
  private readonly page;
  private readonly root;
  private lastGold?: number;
  private lastHp?: number;

  constructor(scene: Phaser.Scene, private training: boolean) {
    const root = this.root = scene.add.container(0,0).setDepth(19).setScrollFactor(0);
    this.health = type(scene,205,34,"",20,snow,true);
    this.bar = scene.add.graphics();
    this.money = type(scene,1206,39,"",21,snow,true);
    const sg = scene.add.graphics();
    plate(sg,0,0,216,25,navy,white);
    this.shieldBar = scene.add.rectangle(-33,0,64,7,0x38f5ff).setOrigin(0,.5);
    this.shieldValue = type(scene,-58,0,"",15,"#75faff");
    this.shieldTime = type(scene,68,0,"",15,"#75faff");
    this.shield = scene.add.container(204,78,[sg,icon(scene,"shield",-91,0,25),this.shieldValue,this.shieldTime,this.shieldBar]);
    if (!training) {
      const bg = scene.add.graphics();
      plate(bg,201,42,244,49,blue,white);
      stripes(bg,334,21,43,orange,2);
      plate(bg,1190,39,121,37,blue,white);
      plate(bg,65,52,77,78,white,blue);
      const face = scene.add.image(65,52,textures.skyline,"rin").setScale(.97);
      const heart = scene.add.graphics().fillStyle(white).fillCircle(121,30,5).fillCircle(129,30,5)
        .fillTriangle(116,31,134,31,125,42);
      root.add([bg,face,heart,this.health,this.bar,this.money,icon(scene,"coin",1155,39,30)]);
    } else {
      this.shield.setPosition(448,623).setScale(.86);
      root.add([this.health,this.bar,this.money]);
      this.health.setVisible(false);
      this.money.setVisible(false);
    }
    root.add(this.shield);

    this.tags = paths.map(path => {
      const chip = scene.add.graphics();
      plate(chip,0,0,99,33,path === "shade" ? 0x5821b7 : path === "blade" ? 0xa9430a : blue,white);
      const mark = scene.add.graphics().setPosition(-32,0).setScale(.24);
      emblem(mark,path,resonance[path].color);
      const title = type(scene,12,0,"",16);
      const group = scene.add.container(0,training ? 621 : 682,[chip,mark,title]);
      root.add(group);
      return {group,title,path};
    });
    this.hint = type(scene,training ? 565 : 25,training ? 620 : 633,"",14)
      .setOrigin(0,.5).setPadding(9,4,9,4).setBackgroundColor("#092876");
    this.page = type(scene,28,664,"",14,"#9fefff").setOrigin(0,.5).setVisible(training);
    root.add([this.hint,this.page]);

    this.slots = [socket(scene,0),socket(scene,1)];
    const dashBg = scene.add.graphics();
    plate(dashBg,0,0,97,64,navy,white);
    const wing = this.wing = scene.add.graphics().fillStyle(white);
    for (let i=0;i<3;i++) wing.fillTriangle(35-i*7,-24+i*8,-28+i*9,-10+i*8,-1+i*4,-7+i*7);
    this.dash = scene.add.graphics();
    const key = scene.add.graphics();
    plate(key,14,27,61,19,white);
    const dodge = scene.add.container(222,3,[dashBg,wing,this.dash,key,type(scene,14,27,"SPACE",13,ink,true)]);
    const tools = scene.add.container(training ? 805 : 974,training ? 645 : 661,
      [...this.slots.map(s => s.root),dodge]).setScale(training ? .88 : 1);
    root.add(tools);
  }

  update(c: CombatController, trainingPage: number) {
    const {run,skills:controller} = c;
    const {ready,dodgeProgress,canQueueSkill} = actionDisplay(c);
    controller.snapshot.forEach((slot,i) => this.slots[i].update(slot,canQueueSkill));
    this.wing.setAlpha(ready ? 1 : .4);
    this.dash.clear().fillStyle(0x0e4bad).fillRect(-39,10,74,7);
    this.dash.fillStyle(0x36f8ff).fillRect(-39,10,74*dodgeProgress,7);
    for (let i=1; i<5; i++) this.dash.fillStyle(navy).fillRect(-39+i*15,10,2,7);
    this.shield.setVisible(run.shield > 0);
    if (run.shield > 0) {
      const shield = run.slots.find(slot => slot?.id === "shield");
      const total = shield ? skills.shield.seconds[shield.level-1] : 0;
      this.shieldBar.setVisible(!!total).setScale(total ? Math.min(1,run.shieldRemaining/total) : 0,1);
      this.shieldValue.setText(String(run.shield));
      this.shieldTime.setText(run.shieldRemaining ? seconds(run.shieldRemaining) : "");
    }
    if (this.training) {
      this.page.setText(trainingPage ? "Ⅱ  护盾 / 引力 / 反击 / 落雷" : "Ⅰ  突进 / 回旋 / 月牙 / 超载");
    } else {
      const {current,max} = run.hp.state;
      this.health.setText(current+" / "+max);
      this.bar.clear().fillStyle(navy).fillRect(110,48,198,12)
        .fillStyle(current <= max/3 ? 0xff3349 : orange).fillRect(110,48,198*current/max,12);
      if (this.lastHp !== undefined && current < this.lastHp) slash(this.root,144,50,160,0xff374e);
      this.lastHp = current;
      this.money.setText(String(run.gold));
      if (this.lastGold !== undefined && this.lastGold !== run.gold) slash(this.root,1150,46,98);
      this.lastGold = run.gold;
    }
    let left = 77;
    for (const {path,group,title} of this.tags) {
      const rank = run.ranks[path];
      group.setVisible(rank > 0);
      if (!rank) continue;
      group.setX(left);
      title.setText(resonance[path].name+" "+rankSymbols[rank]);
      left += 106;
    }
    const {charges,remaining,noticeTime,notice} = controller.resonance;
    const boost = run.stats.remaining("boost");
    const hint = c.dodgeDirection ? (c.bufferedAction === "attack" ? "闪袭已蓄势" : "左键接闪袭")
      : noticeTime ? notice : charges ? "引星 ×"+charges+"  "+seconds(remaining) : "";
    const message = [hint,boost ? "超载 "+seconds(boost) : ""].filter(Boolean).join("   ");
    this.hint.setVisible(!!message).setText(message).setScale(Math.min(1,(this.training ? 182 : 300)/this.hint.width));
  }

  perfect() {
    if (!this.training) cutIn(this.root.scene,"完美闪避");
    slash(this.root,this.training ? 990 : 1160,this.training ? 638 : 650,121,0xffcc00);
  }
}
