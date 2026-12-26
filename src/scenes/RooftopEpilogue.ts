import Phaser from "phaser";
import notice from "../assets/rooftop-ending/notice.png";
import pickup from "../assets/rooftop-ending/pickup.png";
import answer from "../assets/rooftop-ending/answer.png";
import lookUp from "../assets/rooftop-ending/return.png";
import { chapterOneTitle, rooftopWhiteout, studentCard, type StoryEvent } from "../story/chapterOne";
import { StoryAudio } from "../story/StoryAudio";
import { button, label } from "../ui/academyWidgets";

type Shot = Extract<StoryEvent, { type: "endingShot" }>;
const images = { notice, pickup, answer, return: lookUp };
const key = (image: keyof typeof images) => "rooftop-ending-" + image;
const ease = (t: number) => Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp(t, 0, 1));

export function preloadEpilogue(scene: Phaser.Scene) {
  for (const image of Object.keys(images) as (keyof typeof images)[]) {
    if (!scene.textures.exists(key(image))) scene.load.image(key(image), images[image]);
  }
  StoryAudio.preloadAir(scene);
  StoryAudio.preload(scene, true);
}

// 校名与姓名按证件印刷面的倾斜角度排版，保留左侧校徽和磨损照片。
function printCard(scene: Phaser.Scene, layer: Phaser.GameObjects.Container) {
  const ink = "#34354b";
  const heading = label(scene, 0, 0, studentCard.heading, 40, ink, true).setLetterSpacing(2);
  const rule = scene.add.rectangle(0, 61, 365, 1, 0x926f47).setOrigin(0);
  const name = label(scene, 0, 110, studentCard.name, 49, ink, true);
  for (const text of [heading, name]) text.setFontFamily("STSong, SimSun, serif");
  const print = scene.add.container(-106, -164, [heading, rule, name]).setRotation(-0.019).setAlpha(0.92);
  layer.add(print);
}

export class RooftopEpilogue {
  private readonly reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly layer: Phaser.GameObjects.Container;
  private readonly particles: Phaser.GameObjects.Graphics;
  private readonly whiteout: Phaser.GameObjects.Rectangle;
  private readonly skip: Phaser.GameObjects.Container;
  private shot?: Shot;
  private elapsed = 0;
  private time = 0;
  complete = false;

  constructor(private readonly scene: Phaser.Scene, skip: () => void) {
    this.layer = scene.add.container(640, 360).setDepth(-3);
    this.particles = scene.add.graphics().setDepth(-2);
    this.whiteout = scene.add.rectangle(640, 360, 1280, 720, rooftopWhiteout.color).setDepth(2);
    this.skip = button(scene, 1163, 49, 144, "跳过  [Esc]", skip).setAlpha(0.78);
  }

  show(shot: Shot) {
    this.shot = shot;
    this.elapsed = 0;
    this.layer.removeAll(true);
    const image = this.scene.add.image(0, 0, key(shot.image)).setDisplaySize(1280, 720);
    this.layer.add(image);
    if (shot.image === "pickup") printCard(this.scene, this.layer);
    this.update(0);
  }

  update(delta: number) {
    if (!this.shot || this.complete) return;
    this.elapsed += delta;
    this.time += delta;
    const { image, durationMs } = this.shot;
    const t = ease(this.elapsed / durationMs);
    const reveal = image === "notice" ? ease((this.elapsed - rooftopWhiteout.holdMs) / rooftopWhiteout.fadeMs) : 1;
    this.whiteout.setAlpha(1 - reveal);
    this.skip.setVisible(reveal > 0.02);

    let zoom = 1;
    if (image === "answer") zoom = 1.18 + (this.reduced ? 0 : 0.07 * t);
    else if (!this.reduced) {
      if (image === "notice") zoom = 1 + 0.075 * (1 - reveal);
      else if (image === "return") zoom = 1.1 - 0.1 * t;
      else zoom = 1 + 0.09 * t;
    }
    this.layer.setScale(zoom).setPosition(
      image === "answer" ? 640 - (zoom - 1) * 630 : 640, image === "answer" ? 312 : 360);
    const g = this.particles.clear();
    if (this.reduced || image === "pickup") return;
    const count = image === "notice" ? 22 : 58;
    for (let i = 0; i < count; i++) {
      const age = (this.time / (4800 + i * 70) + i * 0.618) % 1;
      const x = (i * 397 + age * 160 + 28 * Math.sin(age * 6 + i)) % 1280;
      const y = (1 - age) * 720;
      const a = Math.sin(Math.PI * age) * (0.55 + 0.35 * Math.sin(age * 18 + i))
        * (image === "notice" ? 0.38 * (1 - t) : 1);
      g.fillStyle(0xffdf90, a * 0.23).fillCircle(x, y, 4 + i % 6);
      g.fillStyle(0xfff9dc, a).fillEllipse(x, y, 2 + i % 3, 3 + i % 5);
    }
  }

  finish(retry: () => void, menu: () => void) {
    this.complete = true;
    this.skip.destroy();
    const scene = this.scene;
    const paper = scene.add.rectangle(640, 360, 1280, 720, 0xfcfeff).setDepth(3).setAlpha(this.whiteout.alpha);
    this.whiteout.destroy();
    const title = label(scene, 640, 350, chapterOneTitle, 40, "#173852")
      .setOrigin(0.5).setLetterSpacing(5).setFontFamily("STSong, SimSun, serif");
    const rule = scene.add.graphics().lineStyle(1, 0xa7bfcd)
      .lineBetween(414, 416, 618, 416).lineBetween(662, 416, 866, 416)
      .fillStyle(0xc59b59).fillPoints([
        { x: 640, y: 405 }, { x: 645, y: 416 }, { x: 640, y: 427 }, { x: 635, y: 416 },
      ], true);
    const chapter = scene.add.container(0, 0, [title, rule]).setDepth(4).setAlpha(0);
    scene.tweens.add({ targets: paper, alpha: 1, duration: 1300, ease: "Sine.InOut" });
    scene.tweens.add({ targets: chapter, alpha: 1, duration: 1050, delay: 1450, ease: "Sine.InOut" });
    scene.time.delayedCall(3550, () => {
      const controls = scene.add.container(0, 0, [
        button(scene, 537, 592, 188, "从天台重试  [T]", retry),
        button(scene, 743, 592, 188, "返回主菜单  [M]", menu, true),
      ]).setDepth(4).setAlpha(0);
      scene.tweens.add({ targets: controls, alpha: 1, duration: 450 });
    });
  }
}
