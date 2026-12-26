import type Phaser from "phaser";
import { storyTextures } from "../core/assets";
import { speakers, type StoryLine } from "../story/chapterOne";
import { label, palette } from "./academyWidgets";

const styles = {
  thought: { color: "#455a79", accent: 0x798ab7 },
  dialogue: { color: "#173852", accent: 0x3976a3 },
  comms: { color: "#135269", accent: 0x1996a5 },
};

export class StoryDialogue {
  private readonly narration: Phaser.GameObjects.Container;
  private readonly roomShade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Container;
  private readonly rin: Phaser.GameObjects.Image;
  private readonly terminal: Phaser.GameObjects.Container;
  private readonly speaker: Phaser.GameObjects.Text;
  private readonly nameBar: Phaser.GameObjects.Container;
  private readonly accent: Phaser.GameObjects.Rectangle;
  private readonly body: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly controls: Phaser.GameObjects.Container;
  private activeText!: Phaser.GameObjects.Text;
  private narrationLines = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly overMap = false) {
    this.narration = scene.add.container(0, 0).setVisible(false);

    const { width, height } = scene.scale.gameSize;
    this.roomShade = scene.add.rectangle(0, 0, width, height, 0x112a43, 0.09)
      .setOrigin(0).setDepth(-0.5).setVisible(false);
    this.rin = scene.add.image(367, 649, storyTextures.portraits.rin)
      .setOrigin(0.5, 1).setDisplaySize(434, 542).setVisible(false);

    const receiverLeft = 820;
    const receiverTop = 90;
    const receiverWidth = 368;
    const receiverHeight = 405;
    const headerHeight = 35;
    const portraitInset = 8;
    const receiver = scene.add.rectangle(receiverLeft, receiverTop, receiverWidth, receiverHeight, 0xeaf8ff)
      .setOrigin(0).setStrokeStyle(1, 0xa0dce9);
    const receiverHead = scene.add.rectangle(receiverLeft, receiverTop, receiverWidth, headerHeight, 0x123b55)
      .setOrigin(0);
    const receiverLight = scene.add.circle(receiverLeft + 17, receiverTop + headerHeight / 2, 4, palette.sky);
    const receiverTitle = label(scene, receiverLeft + 30, receiverTop + 8, "通讯中", 15, palette.text, true);
    const maho = scene.add.image(
      receiverLeft + receiverWidth / 2, receiverTop + headerHeight + portraitInset, storyTextures.portraits.maho,
    ).setOrigin(0.5, 0);
    const portraitScale = 456 / maho.width;
    const cropWidth = Math.floor((receiverWidth - 2) / portraitScale);
    const cropHeight = Math.floor((receiverHeight - headerHeight - portraitInset - 1) / portraitScale);
    maho.setScale(portraitScale).setCrop(Math.floor((maho.width - cropWidth) / 2), 0, cropWidth, cropHeight);
    this.terminal = scene.add.container(0, 0, [
      receiver, maho, receiverHead, receiverLight, receiverTitle,
    ]).setVisible(false);

    const shadow = scene.add.rectangle(640, 594, 1120, 148, palette.ink, 0.20);
    const card = scene.add.rectangle(640, 588, 1120, 148, palette.light, 0.97)
      .setStrokeStyle(1, 0xb2d9e6);
    this.accent = scene.add.rectangle(83, 588, 6, 148, palette.sky);
    const separator = scene.add.rectangle(640, 568, 1054, 1, 0xc3dbe6);
    this.speaker = label(scene, 113, 534, "", 22, "#173852", true);
    this.nameBar = scene.add.container(0, 0, [separator, this.speaker]).setVisible(false);
    this.body = label(scene, 113, 587, "", 26, "#173852");
    this.panel = scene.add.container(0, 0, [
      shadow, card, this.accent, this.nameBar, this.body,
    ]).setVisible(false);

    const controlPlate = scene.add.rectangle(1088, 686, 224, 31, 0x112c47, 0.88)
      .setStrokeStyle(1, 0x83c4d9, 0.6);
    this.hint = label(scene, 1178, 686, "", 14, palette.text, true).setOrigin(1, 0.5);
    this.controls = scene.add.container(0, 0, [controlPlate, this.hint]).setVisible(false);
  }

  show(line: StoryLine): string {
    let subtitle = line.text;
    if (line.kind === "narration") {
      this.roomShade.setVisible(false);
      this.panel.setVisible(false);
      const text = label(this.scene, 0, 270 + this.narrationLines * 64, subtitle, 30, palette.text);
      text.setX((this.scene.scale.gameSize.width - text.width) / 2).setText("");
      this.narration.add(text).setVisible(true);
      this.narrationLines++;
      this.activeText = text;
    } else {
      this.roomShade.setVisible(true);
      this.narration.setVisible(false);
      const style = styles[line.kind];
      const isThought = line.kind === "thought";
      subtitle = isThought ? `（${line.text}）` : `「${line.text}」`;
      this.rin.setVisible(!this.overMap).setTint(line.speaker === "rin" ? 0xffffff : 0xedf3fa);
      this.speaker.setText(speakers[line.speaker]);
      this.nameBar.setVisible(!isThought);
      this.accent.setFillStyle(style.accent);
      this.body.setY(isThought ? 573 : 587).setColor(style.color);
      this.panel.setVisible(true);
      this.activeText = this.body;
    }
    this.controls.setVisible(true);
    this.setText("", false);
    return subtitle;
  }

  setText(text: string, complete: boolean): void {
    this.activeText.setText(text);
    this.hint.setText(complete ? "点击 / Enter 继续  ▸" : "点击 / Enter 显示全文");
  }

  connect(onReady: () => void): void {
    this.panel.setVisible(false);
    this.controls.setVisible(false);
    this.terminal.setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: this.terminal, alpha: 1, duration: 450, ease: "Sine.Out", onComplete: onReady });
  }

  fadeOut(onComplete: () => void): void {
    const targets = [this.narration, this.panel, this.controls, ...(this.overMap ? [this.roomShade, this.terminal] : [])];
    this.scene.tweens.add({
      targets,
      alpha: 0, duration: 220, ease: "Sine.In",
      onComplete: () => {
        for (const element of targets) element.setVisible(false).setAlpha(1);
        onComplete();
      },
    });
  }
}
