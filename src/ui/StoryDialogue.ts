import type Phaser from "phaser";
import { storyTextures } from "../core/assets";
import { speakers, type StoryLine } from "../story/chapterOne";
import { blue, crane, ink, navy, orange, plate, slash, stripes, type, white } from "./Skyline";

const portraitKey = "story-maho-receiver";
const portraitWidth = 192;
const portraitHeight = 144;
const receiverX = 1114;
const receiverY = 89;

function prepareMahoPortrait(textures: Phaser.Textures.TextureManager): void {
  if (textures.exists(portraitKey)) return;

  const source = textures.get(storyTextures.portraits.maho).getSourceImage() as HTMLImageElement;
  const texture = textures.createCanvas(portraitKey, portraitWidth * 2, portraitHeight * 2);
  if (!texture) throw new Error("无法创建真帆通讯头像");

  // 保留原始宽高比和透明边缘，仅裁掉下方衣身。双倍采样供窗口缩放使用。
  const cropHeight = source.width * portraitHeight / portraitWidth;
  const context = texture.context;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, source.width, cropHeight, 0, 0, texture.width, texture.height);
  texture.refresh();
}

function createReceiver(scene: Phaser.Scene): Phaser.GameObjects.Container {
  prepareMahoPortrait(scene.textures);
  const frame = scene.add.graphics();
  plate(frame, 0, 114, 224, 218, navy, 0, 0.06);
  plate(frame, 0, 108, 224, 218, white, navy, 0.06);
  plate(frame, 2, 19, 216, 38, blue, 0, 0.20);
  crane(frame, -77, 18, 0.57);
  stripes(frame, 69, 8, 21);

  // 明底承托蓝发，斜线留在边缘，让面部和发梢保持干净。
  frame.fillStyle(0xe1eeff).fillRect(-98, 44, 196, 144);
  frame.fillStyle(0xf4f9ff).fillTriangle(-98, 44, 55, 44, -98, 188);
  stripes(frame, 72, 118, 58, 0xb6d3ff, 1);
  stripes(frame, -69, 50, 38, 0xb6d3ff, 1);

  const maho = scene.add.image(0, 44, portraitKey)
    .setDisplaySize(portraitWidth, portraitHeight).setOrigin(0.5, 0);
  const footer = scene.add.graphics();
  footer.lineStyle(1, 0xb6d3ff).lineBetween(-98, 188, 98, 188);
  footer.fillStyle(orange).fillCircle(-89, 202, 4);
  for (let i = 0; i < 4; i++) {
    const height = 4 + i * 3;
    footer.fillStyle(blue).fillRect(72 + i * 6, 208 - height, 4, height);
  }
  return scene.add.container(receiverX, receiverY, [
    frame,
    maho,
    footer,
    type(scene, -55, 19, speakers.maho, 17).setOrigin(0, 0.5),
    type(scene, -78, 202, "通讯中", 13, ink).setOrigin(0, 0.5),
  ]).setVisible(false);
}

export class StoryDialogue {
  private readonly narration: Phaser.GameObjects.Container;
  private readonly roomShade: Phaser.GameObjects.Rectangle;
  private readonly panel: Phaser.GameObjects.Container;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly rin: Phaser.GameObjects.Image;
  private readonly terminal: Phaser.GameObjects.Container;
  private readonly speaker: Phaser.GameObjects.Text;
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
    this.terminal = createReceiver(scene);

    this.frame = scene.add.graphics();
    this.speaker = type(scene, 190, 0, "", 18).setOrigin(0, 0.5);
    this.body = type(scene, 151, 0, "", 25, ink).setOrigin(0, 0.5)
      .setFontStyle("normal").setWordWrapWidth(964, true).setLineSpacing(5);
    this.panel = scene.add.container(0, 0, [
      this.frame, this.speaker, this.body,
    ]).setVisible(false);

    const controlPlate = scene.add.graphics();
    plate(controlPlate, 1058, 685, 252, 28, navy, white);
    stripes(controlPlate, 1153, 678, 14, orange, 2);
    this.hint = type(scene, 1049, 685, "", 14);
    this.controls = scene.add.container(0, 0, [controlPlate, this.hint]).setVisible(false);
  }

  show(line: StoryLine, compact = false): string {
    let subtitle = line.text;
    if (line.kind === "narration") {
      this.roomShade.setVisible(false);
      this.rin.setVisible(false);
      this.panel.setVisible(false);
      const text = type(this.scene, this.scene.scale.gameSize.width / 2, 286 + this.narrationLines * 64, "", 30)
        .setFontStyle("normal");
      this.narration.add(text).setVisible(true);
      this.narrationLines++;
      this.activeText = text;
    } else {
      this.roomShade.setVisible(true);
      this.narration.setVisible(false);
      const isThought = line.kind === "thought";
      subtitle = isThought ? `（${line.text}）` : `「${line.text}」`;
      this.rin.setVisible(!this.overMap).setTint(line.speaker === "rin" ? 0xffffff : 0xedf3fa);
      this.drawPanel(line, compact);
      this.panel.setVisible(true);
      this.activeText = this.body;
    }
    this.controls.setVisible(true);
    this.setText("", false);
    return subtitle;
  }

  private drawPanel(line: Exclude<StoryLine, { kind: "narration" }>, compact: boolean): void {
    const thought = line.kind === "thought";
    const comms = line.kind === "comms";
    // 窄版给片尾证件留出空间。姓名签悬在上缘，正文可以使用整块票面。
    const height = compact ? 64 : 110;
    const centerY = 660 - height / 2;
    const headerY = 660 - height + 3;
    const frame = this.frame.clear();
    plate(frame, 640, centerY + 6, 1064, height, navy, 0, 0.23);
    plate(frame, 640, centerY, 1064, height, thought ? 0xebf3ff : white, blue, 0.23);
    const flagTop = 670 - height;
    const flagLeft = 115 - height * 0.115;
    frame.fillStyle(orange).fillPoints([
      { x: flagLeft, y: 650 }, { x: flagLeft + 7, y: 650 },
      { x: 134 + height * 0.115, y: flagTop }, { x: 127 + height * 0.115, y: flagTop },
    ], true);
    stripes(frame, 1101, 634, 16, orange, 2);
    if (!thought) {
      plate(frame, 221, headerY, comms ? 222 : 198, 37, comms ? navy : blue, white);
      if (comms) {
        for (let i = 0; i < 4; i++) {
          const size = 5 + i * 3;
          frame.fillStyle(0x78eaff).fillRect(131 + i * 6, headerY + 7 - size, 4, size);
        }
      } else {
        crane(frame, 153, headerY, 0.65);
      }
    }
    this.speaker.setPosition(comms ? 165 : 178, headerY)
      .setText(thought ? "" : speakers[line.speaker]).setVisible(!thought);
    this.body.setY(centerY + (thought ? 0 : 7)).setFontSize(compact ? 22 : 25)
      .setColor(thought ? "#25498e" : ink);
  }

  setText(text: string, complete: boolean): void {
    this.activeText.setText(text);
    this.hint.setText(complete ? "点击 / Enter  继续  ›" : "点击 / Enter  显示全文");
  }

  connect(onReady: () => void): void {
    this.panel.setVisible(false);
    this.controls.setVisible(false);
    this.terminal.setX(receiverX + 18).setVisible(true).setAlpha(0);
    slash(this.terminal, -90, 216, 124);
    this.scene.tweens.add({
      targets: this.terminal, x: receiverX, alpha: 1, duration: 450, ease: "Sine.Out", onComplete: onReady,
    });
  }

  fadeOut(onComplete: () => void): void {
    const targets = [this.narration, this.panel, this.controls, this.roomShade, this.terminal];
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
