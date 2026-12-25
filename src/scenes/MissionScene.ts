import Phaser from "phaser";
import { storyTextures } from "../core/assets";
import { mission001 } from "../story/chapterOne";
import { button, label, palette } from "../ui/academyWidgets";
import { sceneKeys } from "./sceneKeys";

export class MissionScene extends Phaser.Scene {
  private leaving = false;

  constructor() {
    super(sceneKeys.mission);
  }

  create(): void {
    this.leaving = false;
    const { width, height } = this.scale.gameSize;
    this.add.image(0, 0, storyTextures.backgrounds.city).setOrigin(0).setDisplaySize(width, height);

    this.add.rectangle(942, 368, 520, 550, palette.ink, 0.23);
    this.add.rectangle(936, 360, 520, 550, palette.light, 0.97).setStrokeStyle(1, 0xb8dfeb);
    const trim = this.add.graphics();
    trim.fillStyle(0x238ca8).fillRect(676, 85, 520, 4);
    trim.lineStyle(1, 0xc3dbe6).lineBetween(716, 213, 1156, 213);
    trim.lineBetween(716, 526, 1156, 526);

    label(this, 716, 123, `委托编号  ${mission001.id}`, 17, "#226e89", true);
    label(this, 714, 153, mission001.name, 34, "#173852", true);
    label(this, 716, 236, "委托单位", 16, "#46627a");
    label(this, 716, 263, mission001.issuer, 23, "#173852", true);
    label(this, 944, 236, "出勤人员", 16, "#46627a");
    label(this, 944, 263, mission001.agent, 23, "#173852", true);
    label(this, 716, 321, "危险等级", 16, "#46627a");
    this.add.rectangle(736, 367, 40, 32, 0xd9f4f7).setStrokeStyle(1, 0x9ad0dd);
    label(this, 736, 367, mission001.danger, 21, "#17617b", true).setOrigin(0.5);
    label(this, 944, 321, "任务奖励", 16, "#46627a");
    label(this, 944, 351, mission001.reward, 23, "#173852", true);
    label(this, 716, 420, "任务目标", 16, "#46627a");
    label(this, 716, 450, mission001.objective, 23, "#173852", true);
    button(this, 784, 571, 136, "返回主菜单", () => this.leave(sceneKeys.menu));
    button(this, 1066, 571, 180, "确认出勤", () => this.leave(sceneKeys.skyGarden), true);
    label(this, 1156, 607, "Enter / Space 确认", 13, "#46627a").setOrigin(1, 0);

    this.cameras.main.fadeIn(450, 10, 21, 40);
    this.input.keyboard
      ?.on("keydown-ENTER", this.confirm, this)
      .on("keydown-SPACE", this.confirm, this);
  }

  private confirm(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) this.leave(sceneKeys.skyGarden);
  }

  private leave(destination: typeof sceneKeys.skyGarden | typeof sceneKeys.menu): void {
    if (this.leaving) return;
    this.leaving = true;
    const camera = this.cameras.main;
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(destination, { stage: 0 }));
    camera.fade(280, 10, 21, 40, true);
  }
}
