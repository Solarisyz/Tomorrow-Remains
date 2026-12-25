import type Phaser from "phaser";
import type { HealthState } from "../core/contracts";
import { restartKey } from "../core/keyBindings";
import { button, label, palette } from "./academyWidgets";

export class AcademyHud {
  private readonly healthText: Phaser.GameObjects.Text;
  private readonly healthFill: Phaser.GameObjects.Rectangle;
  private readonly wave: Phaser.GameObjects.Text;
  private readonly info: Phaser.GameObjects.Text;
  private overlay?: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly actions: { stats: () => void; resume: () => void; retry: () => void; menu: () => void },
  ) {
    const frame = scene.add.graphics().setDepth(10);
    frame.fillStyle(palette.ink, 0.96).fillRoundedRect(26, 24, 250, 72, 12)
      .fillRoundedRect(870, 24, 384, 72, 12).fillRoundedRect(26, 655, 278, 45, 9)
      .fillRoundedRect(611, 655, 643, 45, 9);
    frame.fillStyle(palette.sky).fillRect(41, 39, 3, 40);
    label(scene, 54, 35, "第一关  /  科技学园", 13, palette.aqua, true).setDepth(11);
    label(scene, 53, 52, "日曜广场", 26, palette.text, true).setDepth(11);
    this.wave = label(scene, 889, 34, "", 19, palette.text, true).setDepth(11);
    this.info = label(scene, 890, 63, "", 14, palette.muted).setDepth(11);

    label(scene, 42, 668, "生命", 14, palette.muted, true).setDepth(11);
    scene.add.rectangle(81, 678, 134, 7, palette.blue).setOrigin(0, 0.5).setDepth(11);
    this.healthFill = scene.add.rectangle(81, 678, 134, 7, palette.sky).setOrigin(0, 0.5).setDepth(12);
    this.healthText = label(scene, 289, 678, "", 14).setOrigin(1, 0.5).setDepth(11);
    label(scene, 932, 678,
      `WASD 移动转向   左键 朝鼠标挥剑   Space/Shift 闪避   Q/E 技能   Esc 暂停   ${restartKey} 重开   M 菜单`,
      14, palette.text).setOrigin(0.5).setDepth(11);
  }

  showHealth({ current, max }: HealthState): void {
    this.healthText.setText(`${current} / ${max}`);
    this.healthFill.setScale(current / max, 1).setFillStyle(current <= 30 ? 0xff9b89 : palette.sky);
  }

  showWave(index: number, total: number, status: string, hint: string): void {
    this.wave.setText(`波次 ${index} / ${total}    ·    ${status}`);
    this.info.setText(hint);
  }

  hideOverlay(): void {
    this.overlay?.destroy();
    this.overlay = undefined;
  }

  showOverlay(kind: "pause" | "defeat"): void {
    this.hideOverlay();
    const { scene, actions } = this;
    const width = 400;
    const height = kind === "pause" ? 280 : 230;
    const shade = scene.add.rectangle(640, 360, 1280, 720, 0x112038, 0.72).setInteractive();
    const panel = scene.add.rectangle(640, 360, width, height, palette.ink).setStrokeStyle(1, palette.line);
    const top = 360 - height / 2;
    const title = kind === "pause" ? "行动暂停" : "挑战失败";
    const subtitle = kind === "pause" ? "Esc 继续挑战" : `按 ${restartKey} 重新挑战`;
    const heading = label(scene, 640, top + 37, title, 32, palette.text, true).setOrigin(0.5);
    const hint = label(scene, 640, top + 77, subtitle, 16, palette.muted).setOrigin(0.5);
    this.overlay = scene.add.container(0, 0, [shade, panel, heading, hint]).setDepth(20);


    const bottom = top + height - 39;
    const retry = button(scene, kind === "pause" ? 640 : 561, bottom, 136, "重新挑战", actions.retry, true);
    const menu = button(scene, kind === "pause" ? 784 : 719, bottom, 136, "返回菜单", actions.menu);
    this.overlay.add([retry, menu]);
    if (kind === "pause") {
      this.overlay.add(button(scene, 640, bottom-65, 160, "角色属性", actions.stats));
      this.overlay.add(button(scene, 496, bottom, 136, "继续", actions.resume, true));
    }
  }

}
