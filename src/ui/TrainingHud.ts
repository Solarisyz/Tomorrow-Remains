import Phaser from "phaser";
import type { HealthState } from "../core/contracts";
import { restartKey, skillKeys } from "../core/keyBindings";

const font = "Segoe UI, Microsoft YaHei, sans-serif";

export class TrainingHud {
  private readonly healthFill: Phaser.GameObjects.Rectangle;
  private readonly healthText: Phaser.GameObjects.Text;
  private readonly pauseOverlay: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene) {
    const title = this.label(56, 6, "Tomorrow Remains", 24, "#f2eee6").setFontStyle("bold");
    this.label(title.x + title.width + 16, 12, "训练场", 15, "#9fadc2");
    this.label(1224, 12, `WASD 移动与转向    ·    鼠标瞄准    ·    Esc 暂停    ·    ${restartKey} 重开    ·    F2 调试`,
      15, "#e7edf5").setOrigin(1, 0);

    const graphics = scene.add.graphics();
    graphics.lineStyle(1, 0x37465d).strokeLineShape(new Phaser.Geom.Line(56, 622, 1224, 622));
    graphics.fillStyle(0x1b2638).fillRoundedRect(56, 660, 244, 10, 4);
    this.healthFill = scene.add.rectangle(57, 665, 242, 6, 0x7dd8bf).setOrigin(0, 0.5);
    this.label(56, 638, "生命", 14, "#a8b6c9");
    this.healthText = this.label(300, 637, "", 14, "#def7ee").setOrigin(1, 0);

    const slots = [
      ["左键", "普通攻击"],
      ["右键", "特殊攻击"],
      ["Space", "闪避"],
      ...skillKeys.map((key) => [key, "技能"]),
    ];
    this.label(582, 638, "动作键 · 输入预留", 13, "#a8b6c9");
    slots.forEach(([key, label], index) => {
      const left = 582 + index * 109;
      graphics.fillStyle(0x141e2d).fillRoundedRect(left, 660, 97, 30, 5);
      graphics.lineStyle(1, 0x28384f).strokeRoundedRect(left, 660, 97, 30, 5);
      const keyText = this.label(left + 8, 666, key, 14, "#dcbd92");
      this.label(left + keyText.width + 15, 666, label, 13, "#97a6bf");
    });

    const shade = scene.add.rectangle(640, 360, 1280, 720, 0x070c16, 0.74);
    const panel = scene.add.rectangle(640, 360, 344, 134, 0x192538).setStrokeStyle(1, 0x647893);
    const pauseTitle = this.label(640, 334, "训练暂停", 29, "#f4e8d6").setOrigin(0.5);
    const controls = this.label(640, 381, `Esc 继续    ·    ${restartKey} 重开`, 16, "#bac8dc").setOrigin(0.5);
    this.pauseOverlay = scene.add.container(0, 0, [shade, panel, pauseTitle, controls]).setDepth(20).setVisible(false);
  }

  showHealth({ current, max }: HealthState): void {
    this.healthText.setText(`${current} / ${max}`);
    this.healthFill.setScale(max > 0 ? Phaser.Math.Clamp(current / max, 0, 1) : 0, 1);
  }

  showPaused(paused: boolean): void {
    this.pauseOverlay.setVisible(paused);
  }

  private label(x: number, y: number, text: string, fontSize: number, color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, text, { fontFamily: font, fontSize, color });
  }
}
