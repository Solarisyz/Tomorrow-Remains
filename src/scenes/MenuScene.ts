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
    const heading = label(this, 47, 207, "", 17, palette.muted);
    const entries = this.add.container();

    const showMain = () => {
      heading.setText("选择挑战");
      entries.removeAll(true);
      entries.add([
        button(this, 249, 316, 408, "第一章入口", showChapter, true),
        button(this, 249, 379, 408, "进入训练营", () => this.scene.start(sceneKeys.game, {})),
      ]);
    };

    const showChapter = () => {
      heading.setText("第一章 · 晴空下的异响");
      entries.removeAll(true);
      entries.add([
        button(this, 249, 298, 408, "播放第一章序幕", () => this.scene.start(sceneKeys.story, {}), true),
        button(this, 249, 356, 408, "空中庭院调查 · 日耀广场", () => this.scene.start(sceneKeys.skyGarden, { stage: 0 })),
        button(this, 249, 414, 408, "直达教学楼休息站", () =>
          this.scene.start(sceneKeys.floatingSchool, { stage: "entrance" })),
        button(this, 249, 472, 408, "直达稳定区", () =>
          this.scene.start(sceneKeys.floatingSchool, { stage: "stable" })),
        button(this, 249, 550, 408, "返回主菜单", showMain),
      ]);
    };

    showMain();
  }
}
