import Phaser from "phaser";
import { textures } from "../core/assets";
import { button, label, palette } from "../ui/academyWidgets";
import { sceneKeys } from "./sceneKeys";

export class MenuScene extends Phaser.Scene {
  constructor() {
    super(sceneKeys.menu);
  }

  create(): void {
    const { width, height } = this.scale.gameSize;
    this.add.image(0, 0, textures.gardenView).setOrigin(0).setDisplaySize(width, height);
    this.add.rectangle(0, 0, 505, height, palette.ink, 0.97).setOrigin(0);
    const trim = this.add.graphics();
    trim.fillStyle(palette.sky).fillRect(45, 65, 42, 3);
    trim.lineStyle(1, palette.line, 0.65).lineBetween(45, 246, 453, 246);

    label(this, 44, 83, "TOMORROW", 51, palette.text, true);
    label(this, 45, 139, "REMAINS", 51, palette.aqua, true);
    label(this, 47, 207, "选择挑战", 17, palette.muted);

    this.add.rectangle(249, 330, 408, 126, palette.blue).setStrokeStyle(1, palette.line);
    label(this, 63, 277, "第一章 · 晴空下的异响", 14, palette.aqua, true);
    label(this, 62, 300, "空中庭院", 28, palette.text, true);
    label(this, 63, 346, "三处调查区域", 15, palette.muted);
    button(this, 370, 333, 128, "开始调查", () => this.scene.start(sceneKeys.skyGarden, { stage: 0 }), true);

    this.add.rectangle(249, 481, 408, 126, 0x192f48).setStrokeStyle(1, palette.line);
    label(this, 63, 428, "自由练习", 14, palette.gold, true);
    label(this, 62, 451, "训练营", 28, palette.text, true);
    label(this, 63, 497, "长剑三连击与闪避取消", 15, palette.muted);
    button(this, 370, 484, 128, "进入训练", () => this.scene.start(sceneKeys.game));

    button(this, 127, 601, 164, "播放第一章序幕", () => this.scene.start(sceneKeys.story, {}));
    button(this, 327, 601, 212, "日曜广场 · 试炼", () => this.scene.start(sceneKeys.academy, {}));
    button(this, 239, 655, 388, "直达教学楼休息站", () =>
      this.scene.start(sceneKeys.floatingSchool, { stage: "entrance" }));
  }
}
