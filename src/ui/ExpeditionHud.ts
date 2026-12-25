import type Phaser from "phaser";
import type { HealthState } from "../core/contracts";
import { speakers, type StoryLine } from "../story/chapterOne";
import { button, label, palette } from "./academyWidgets";

const paper = 0x122c42;
const ice = "#a1edf2";

export class ExpeditionHud {
  private readonly status: Phaser.GameObjects.Text;
  private readonly health: Phaser.GameObjects.Text;
  private readonly healthBar: Phaser.GameObjects.Rectangle;
  private readonly dashBar: Phaser.GameObjects.Rectangle;
  private readonly prompt: Phaser.GameObjects.Text;
  private readonly caption: Phaser.GameObjects.Text;
  private modal?: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene, mapName: string, section: string) {
    const panels = scene.add.graphics();
    panels.fillStyle(paper, 0.94)
      .fillRoundedRect(28, 22, 306, 66, 9)
      .fillRoundedRect(502, 28, 276, 46, 9)
      .fillRoundedRect(946, 22, 306, 66, 9);
    panels.fillStyle(0x365a6f).fillRoundedRect(960, 56, 204, 7, 3).fillRoundedRect(960, 72, 204, 3, 2);
    panels.fillStyle(0x64d9e1).fillRect(29, 35, 3, 40);
    this.status = label(scene, 640, 51, "", 17, palette.text, true).setOrigin(0.5);
    this.health = label(scene, 1164, 34, "", 13, palette.text, true).setOrigin(1, 0);
    this.healthBar = scene.add.rectangle(960, 56, 204, 7, 0x81edde).setOrigin(0);
    this.dashBar = scene.add.rectangle(960, 72, 204, 3, 0xa7cafe).setOrigin(0);
    this.caption = label(scene, 640, 632, "", 16).setOrigin(0.5)
      .setBackgroundColor("#122c42").setPadding(16, 7, 16, 7).setVisible(false);
    this.prompt = label(scene, 640, 677, "", 16, palette.text, true).setOrigin(0.5)
      .setBackgroundColor("#122c42").setPadding(16, 8, 16, 8).setVisible(false);
    scene.add.container(0, 0, [
      panels,
      label(scene, 46, 31, section, 14, ice, true),
      label(scene, 46, 49, mapName, 24, palette.text, true),
      label(scene, 960, 32, "朝雾凛", 15, palette.text, true),
      label(scene, 1174, 53, "生命", 12, palette.muted),
      label(scene, 1174, 67, "闪避", 12, palette.muted),
      this.status, this.health, this.healthBar, this.dashBar, this.caption, this.prompt,
    ]).setDepth(20).setScrollFactor(0);
  }

  setStatus(status: string): void { this.status.setText(status); }

  setHealth({ current, max }: HealthState): void {
    this.health.setText(`${current} / ${max}`);
    this.healthBar.setScale(current / max, 1).setFillStyle(current <= max / 3 ? 0xff957d : 0x81edde);
  }

  setDodge(progress: number): void { this.dashBar.setScale(progress, 1); }

  setPrompt(text: string): void { this.prompt.setText(text).setVisible(Boolean(text)); }

  setCaption(line?: StoryLine): void {
    if (!line) {
      this.caption.setVisible(false);
      return;
    }
    const text = {
      comms: "「" + line.text + "」", dialogue: "「" + line.text + "」",
      thought: "（" + line.text + "）", narration: line.text,
    }[line.kind];
    const name = line.kind === "comms" || line.kind === "dialogue" ? speakers[line.speaker] + "   " : "";
    this.caption.setText(name + text).setVisible(true);
  }

  showReward(confirm: () => void): void {
    const scene = this.scene;
    const panel = this.dialog("发现共鸣残响", "选择一枚残响，开启下一段通路。当前选项为强化占位。", 364);
    for (const [i, name] of ["锋芒", "疾行", "护持"].entries()) {
      const x = 440 + i * 200;
      const crystal = scene.add.polygon(x, 358, [0, 20, 14, 0, 28, 20, 14, 40], [0x98e9ef, 0xb8caff, 0xe2c9f8][i]);
      const card = scene.add.rectangle(x, 385, 178, 122, 0x22475f).setStrokeStyle(1, 0x588ca4)
        .setScrollFactor(0)
        .setInteractive({ useHandCursor: true })
        .on("pointerover", () => card.setFillStyle(0x33647d))
        .on("pointerout", () => card.setFillStyle(0x22475f))
        .on("pointerup", confirm);
      panel.add([card, crystal, label(scene, x, 401, name, 22, palette.text, true).setOrigin(0.5)]);
    }
  }

  showRest(confirm: () => void): void {
    const panel = this.dialog("教学楼休息站", "选择一项整备。当前选项为占位。", 244);
    panel.add([
      this.fixedButton(473, 152, "检查补给", confirm, true),
      this.fixedButton(640, 152, "整理装备", confirm),
      this.fixedButton(807, 152, "校准终端", confirm),
    ]);
  }

  showPause(resume: () => void, restart: () => void, menu: () => void, stats?: () => void): void {
    const restartLabel = stats ? "重新出勤" : "从入口重开";
    const panel = this.dialog("调查暂停", "Esc 继续   ·   T " + restartLabel + "   ·   M 返回主菜单", 244);
    panel.add([
      ...(stats ? [
        this.fixedButton(418, 132, "继续调查", resume, true),
        this.fixedButton(566, 132, "角色属性", stats),
        this.fixedButton(714, 132, restartLabel, restart),
        this.fixedButton(862, 132, "返回主菜单", menu),
      ] : [
        this.fixedButton(473, 152, "继续调查", resume, true),
        this.fixedButton(640, 152, restartLabel, restart),
        this.fixedButton(807, 152, "返回主菜单", menu),
      ]),
    ]);
  }

  showGardenResult(success: boolean, restart: () => void, menu: () => void, next: () => void): void {
    const panel = this.dialog(
      success ? "空中庭院调查完成" : "返航锚已启动",
      success ? "观测数据已上传。前方通往错位的教学楼。"
        : "生命体征濒危，凛已撤离界隙。可重新从庭院入口出勤。",
      244,
    );
    panel.add(success ? [
      this.fixedButton(473, 152, "前往教学楼", next, true),
      this.fixedButton(640, 152, "重新出勤", restart),
      this.fixedButton(807, 152, "返回主菜单", menu),
    ] : [
      this.fixedButton(547, 158, "重新出勤", restart),
      this.fixedButton(733, 158, "返回主菜单", menu, true),
    ]);
  }

  showResult(title: string, description: string, restart: () => void, menu: () => void): void {
    const panel = this.dialog(title, description, 244);
    panel.add([
      this.fixedButton(547, 158, "从入口重开", restart),
      this.fixedButton(733, 158, "返回主菜单", menu, true),
    ]);
  }

  closeModal(): void {
    this.modal?.destroy();
    this.modal = undefined;
  }

  private fixedButton(x: number, width: number, text: string, action: () => void, primary = false): Phaser.GameObjects.Container {
    const control = button(this.scene, x, 398, width, text, action, primary).setScrollFactor(0);
    // Hit testing reads the interactive child independently of its container.
    control.each((child: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text) => child.setScrollFactor(0));
    return control;
  }

  private dialog(title: string, description: string, height: number): Phaser.GameObjects.Container {
    this.closeModal();
    const scene = this.scene;
    const overlay = scene.add.rectangle(640, 360, 1280, 720, 0x0e2137, 0.68).setScrollFactor(0).setInteractive();
    const box = scene.add.rectangle(640, 350, 638, height, paper, 0.99).setStrokeStyle(1, 0x79bfcc);
    const titleY = 350 - height / 2 + 50;
    const accent = scene.add.rectangle(640, titleY - 34, 45, 3, 0x86e5ed);
    this.modal = scene.add.container(0, 0, [
      overlay, box, accent,
      label(scene, 640, titleY, title, 30, palette.text, true).setOrigin(0.5),
      label(scene, 640, titleY + 43, description, 16, palette.muted).setOrigin(0.5),
    ]).setDepth(40).setScrollFactor(0);
    return this.modal;
  }
}
