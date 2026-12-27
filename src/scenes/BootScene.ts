import Phaser from "phaser";
import { registerSkyline } from "../ui/Skyline";
import { preloadAssets, registerGardenFrames } from "../core/assets";
import { sceneKeys } from "./sceneKeys";

export class BootScene extends Phaser.Scene {
  constructor() {
    super(sceneKeys.boot);
  }

  preload(): void {
    preloadAssets(this.load);
  }

  create(): void {
    if (this.load.totalFailed > 0) {
      this.add.text(640, 360, "游戏资源加载失败，请刷新页面重试。", {
        color: "#f4cdb7",
        fontFamily: "system-ui, sans-serif",
        fontSize: "24px",
      }).setOrigin(0.5);
      return;
    }
    registerSkyline(this.textures);
    registerGardenFrames(this.textures);
    this.scene.start(sceneKeys.menu);
  }
}
