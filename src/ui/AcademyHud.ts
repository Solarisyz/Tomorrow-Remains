import type Phaser from "phaser";
import type { HealthState } from "../core/contracts";
import { restartKey, skillKeys } from "../core/keyBindings";
import { button, label, palette } from "./academyWidgets";

const rewards = [
  { title: "武器提升", subtitle: "长剑强化", accent: 0x85e3ef, icon: "sword" },
  { title: "技能加点", subtitle: "角色技能", accent: 0xd3bcff, icon: "skill" },
  { title: "获取金币", subtitle: "局内货币", accent: 0xffd78e, icon: "coin" },
] as const;

export class AcademyHud {
  private readonly healthText: Phaser.GameObjects.Text;
  private readonly healthFill: Phaser.GameObjects.Rectangle;
  private readonly wave: Phaser.GameObjects.Text;
  private readonly info: Phaser.GameObjects.Text;
  private overlay?: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly actions: { resume: () => void; retry: () => void; menu: () => void },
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
      `WASD 移动转向   左键 向前挥剑   Space/Shift 闪避   ${skillKeys.join("/")} 技能预留   Esc 暂停   ${restartKey} 重开   M 菜单`,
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

  showOverlay(kind: "pause" | "clear" | "defeat"): void {
    this.hideOverlay();
    const { scene, actions } = this;
    const clear = kind === "clear";
    const width = clear ? 794 : 400;
    const height = clear ? 424 : 230;
    const shade = scene.add.rectangle(640, 360, 1280, 720, 0x112038, 0.72).setInteractive();
    const panel = scene.add.rectangle(640, 360, width, height, palette.ink).setStrokeStyle(1, palette.line);
    const top = 360 - height / 2;
    const title = kind === "pause" ? "行动暂停" : clear ? "日曜广场已清理" : "挑战失败";
    const subtitle = kind === "pause" ? "Esc 继续挑战" : clear ? "选择一项强化" : `按 ${restartKey} 重新挑战`;
    const heading = label(scene, 640, top + 37, title, 32, palette.text, true).setOrigin(0.5);
    const hint = label(scene, 640, top + 77, subtitle, 16, palette.muted).setOrigin(0.5);
    this.overlay = scene.add.container(0, 0, [shade, panel, heading, hint]).setDepth(20);

    if (clear) this.addRewards(this.overlay);
    const bottom = top + height - 39;
    const retry = button(scene, kind === "pause" ? 640 : 561, bottom, 136, "重新挑战", actions.retry, !clear);
    const menu = button(scene, kind === "pause" ? 784 : 719, bottom, 136, "返回菜单", actions.menu);
    this.overlay.add([retry, menu]);
    if (kind === "pause") {
      this.overlay.add(button(scene, 496, bottom, 136, "继续", actions.resume, true));
    }
  }

  private addRewards(overlay: Phaser.GameObjects.Container): void {
    const { scene } = this;
    const status = label(scene, 640, 443, "强化效果预览占位", 14, palette.muted).setOrigin(0.5);
    const cards: Phaser.GameObjects.Rectangle[] = [];
    let selected = -1;
    rewards.forEach((reward, index) => {
      const x = 640 + (index - 1) * 244;
      const plate = scene.add.rectangle(x, 334, 222, 166, palette.blue)
        .setStrokeStyle(1, palette.line).setInteractive({ useHandCursor: true });
      cards.push(plate);
      const icon = scene.add.graphics({ x, y: 303 });
      icon.fillStyle(reward.accent, 0.12).fillCircle(0, 0, 26);
      icon.lineStyle(2, reward.accent);
      if (reward.icon === "sword") {
        icon.strokePoints([{ x: -8, y: 12 }, { x: 10, y: -7 }, { x: 12, y: -14 },
          { x: 5, y: -12 }, { x: -12, y: 5 }, { x: -8, y: 12 }]);
        icon.lineBetween(-13, 0, 0, 13);
      } else if (reward.icon === "skill") {
        icon.strokePoints([{ x: 0, y: -15 }, { x: 12, y: 0 }, { x: 0, y: 15 }, { x: -12, y: 0 }], true);
        icon.lineBetween(-5, 0, 5, 0).lineBetween(0, -5, 0, 5);
      } else {
        icon.strokeCircle(0, 0, 13).strokeCircle(0, 0, 8).lineBetween(0, -4, 0, 4);
      }
      const title = label(scene, x, 353, reward.title, 23, palette.text, true).setOrigin(0.5);
      const subtitle = label(scene, x, 382, reward.subtitle, 14, palette.muted).setOrigin(0.5);
      plate.on("pointerover", () => plate.setFillStyle(0x245779))
        .on("pointerout", () => plate.setFillStyle(selected === index ? 0x245779 : palette.blue))
        .on("pointerup", () => {
          selected = index;
          cards.forEach((card, i) => card.setStrokeStyle(i === index ? 3 : 1, i === index ? reward.accent : palette.line)
            .setFillStyle(i === index ? 0x245779 : palette.blue));
          status.setText(`已选 · ${reward.title}`);
        });
      overlay.add([plate, icon, title, subtitle]);
    });
    overlay.add(status);
  }
}
