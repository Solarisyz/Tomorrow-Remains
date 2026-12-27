import Phaser from "phaser";
import { storyTextures, textures } from "../core/assets";
import { action, barcode, blue, crane, ink, orange, slash, stripes, type, white } from "../ui/Skyline";
import { sceneKeys } from "./sceneKeys";

export class MenuScene extends Phaser.Scene {
  constructor() {
    super(sceneKeys.menu);
  }

  create(): void {
    this.add.image(640,360,textures.gardenView).setDisplaySize(1280,720);
    const g = this.add.graphics();
    g.fillStyle(white,.86).fillTriangle(0,0,723,0,440,720).fillTriangle(0,0,440,720,0,720);
    g.fillStyle(blue,.94).fillTriangle(0,0,140,0,0,250);
    stripes(g,725,0,94,white,1);
    stripes(g,515,608,112,orange,2);
    const rin = this.add.image(933,32,storyTextures.portraits.rin).setOrigin(.5,0).setFlipX(true).setScale(.65);
    this.tweens.add({targets:rin,x:{from:1050,to:933},duration:440,ease:"Cubic.Out"});
    const logo = this.add.container(79,120).setAngle(-5);
    const badge = this.add.graphics();
    crane(badge,-10,-62,1.5,white);
    barcode(badge,0,155,19);
    stripes(badge,363,145,32);
    logo.add(badge);
    for (const [i,word] of ["TOMORROW","REMAINS"].entries()) {
      const text = this.add.text(0,i*70,word,{
        fontFamily:"Arial Black, Arial, sans-serif",fontStyle:"italic bold", fontSize:84, color:"#0644c7",
        stroke:"#0644c7",strokeThickness:3,padding:{right:30},resolution:2,
        shadow:{offsetX:4,offsetY:5,blur:0,color:"#ffffff",stroke:true,fill:true},
      }).setOrigin(0,.15);
      text.setScale((i ? 417 : 493)/text.width,1);
      logo.add(text);
    }
    const entries = this.add.container(0,0);
    const showMain = () => {
      entries.removeAll(true);
      entries.add([
        action(this,267,425,344,"第一章入口",showChapter,"blue",61),
        action(this,240,504,344,"进入训练营",() => this.scene.start(sceneKeys.game,{}),"white",61),
      ]);
      slash(entries,154,422,304);
    };
    const showChapter = () => {
      entries.removeAll(true);
      entries.add(type(this,265,342,"第一章    /    晴空下的异响",19,ink));
      const choices = [
        ["播放第一章序幕",sceneKeys.story,{}],
        ["空中庭院调查 · 日耀广场",sceneKeys.skyGarden,{stage:0}],
        ["直达教学楼休息站",sceneKeys.floatingSchool,{stage:"entrance"}],
        ["直达稳定区",sceneKeys.floatingSchool,{stage:"stable"}],
      ] as const;
      choices.forEach(([name,key,data],i) =>
        entries.add(action(this,278-i*15,398+i*62,374,name,() => this.scene.start(key,data),i ? "white" : "orange")));
      entries.add(action(this,205,663,260,"返回主菜单",showMain));
      slash(entries,156,395,300);
    };
    showMain();
    slash(logo,20,115,480);
  }
}
