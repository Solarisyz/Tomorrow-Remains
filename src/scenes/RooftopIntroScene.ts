import Phaser from "phaser";
import thresholdArt from "../../art/reference/rooftop-intro/01-rooftop-threshold.png";
import plazaArt from "../../art/reference/rooftop-intro/02-cloud-plaza.png";
import surfacingArt from "../../art/reference/rooftop-intro/03-ray-surfacing.png";
import revealArt from "../../art/reference/rooftop-intro/04-sky-ray-reveal.png";
import overheadArt from "../../art/reference/rooftop-intro/05-rooftop-battle-view.png";
import { rooftopIntro } from "../story/chapterOne";
import { StoryAudio } from "../story/StoryAudio";
import { button, label, palette } from "../ui/academyWidgets";
import type { FloatingSchoolArrival } from "./FloatingSchoolScene";
import { sceneKeys } from "./sceneKeys";

const frames = {
  threshold: thresholdArt, plaza: plazaArt, surfacing: surfacingArt, reveal: revealArt, overhead: overheadArt,
};
const frameKey = (image: keyof typeof frames) => `rooftop-intro-${image}`;
const mistKey = "rooftop-intro-mist";
const { durationMs, titleAtMs, shots } = rooftopIntro;

type RooftopReturn = Pick<FloatingSchoolArrival, "run" | "stableReturn">;
type Phase = "playing" | "complete" | "leaving";

export class RooftopIntroScene extends Phaser.Scene {
  private arrival!: RooftopReturn;
  private phase: Phase = "playing";
  private elapsedMs = 0;
  private picture!: Phaser.GameObjects.Image;
  private exposure!: Phaser.GameObjects.Rectangle;
  private signal!: Phaser.GameObjects.Image;
  private clouds!: Phaser.GameObjects.Image[];
  private title!: Phaser.GameObjects.Container;
  private skipButton!: Phaser.GameObjects.Container;
  private soundtrack!: StoryAudio;
  private reducedMotion = false;

  constructor() {
    super(sceneKeys.rooftopIntro);
  }

  init(arrival: RooftopReturn): void {
    this.arrival = arrival;
    this.phase = "playing";
    this.elapsedMs = 0;
  }

  preload(): void {
    for (const { image } of shots) {
      const key = frameKey(image);
      if (!this.textures.exists(key)) this.load.image(key, frames[image]);
    }
    StoryAudio.preloadAir(this);
  }

  create(): void {
    const { width, height } = this.scale.gameSize;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.picture = this.add.image(width / 2, height / 2, frameKey(shots[0].image));
    this.createMistTexture();
    this.signal = this.add.image(826, 496, mistKey).setDisplaySize(120, 64).setTint(0xb28aff);
    this.clouds = [
      this.add.image(768, 470, mistKey).setDisplaySize(550, 147),
      this.add.image(1042, 400, mistKey).setDisplaySize(490, 136),
    ];
    this.exposure = this.add.rectangle(0, 0, width, height, 0xf3f7ff).setOrigin(0);

    const titlePanel = this.add.rectangle(0, 0, 228, 78, palette.ink, 0.92)
      .setStrokeStyle(1, palette.line);
    this.title = this.add.container(160, height - 85, [
      titlePanel,
      this.add.rectangle(-114, 0, 3, 47, palette.sky),
      label(this, 0, 0, rooftopIntro.bossName, 34, palette.text, true).setOrigin(0.5),
    ]);
    this.skipButton = button(this, width - 104, 51, 144, "跳过  [Esc]", this.finish);
    this.soundtrack = new StoryAudio(this);
    this.soundtrack.open(0.42);
    this.input.keyboard?.on("keydown-ESC", this.onSkip, this).on("keydown-ENTER", this.onReturn, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off("keydown-ESC", this.onSkip, this).off("keydown-ENTER", this.onReturn, this);
      this.soundtrack.destroy();
    });

    this.drawFrame(0);
    this.cameras.main.fadeIn(280, 28, 26, 57);
  }

  update(_time: number, delta: number): void {
    if (this.phase !== "playing") return;
    this.elapsedMs = Math.min(this.elapsedMs + delta, durationMs);
    if (this.elapsedMs === durationMs) this.finish();
    else this.drawFrame(this.elapsedMs);
  }

  private drawFrame(elapsedMs: number): void {
    const nextIndex = shots.findIndex(shot => shot.startMs > elapsedMs);
    const index = nextIndex === -1 ? shots.length - 1 : nextIndex - 1;
    const { image, startMs, zoom, offsetY } = shots[index];
    const endMs = shots[index + 1]?.startMs ?? durationMs;
    const progress = (elapsedMs - startMs) / (endMs - startMs);
    const eased = Phaser.Math.Easing.Sine.InOut(progress);
    const { width, height } = this.scale.gameSize;
    const key = frameKey(image);
    if (this.picture.texture.key !== key) this.picture.setTexture(key);
    const cover = Math.max(width / this.picture.width, height / this.picture.height);
    const scale = this.reducedMotion ? 1 : Phaser.Math.Linear(zoom[0], zoom[1], eased);
    const panY = this.reducedMotion ? 0 : Phaser.Math.Linear(offsetY[0], offsetY[1], eased);
    this.picture.setScale(cover * scale).setY(height / 2 + panY);

    const exposure = Math.max(0, 1 - Math.abs(elapsedMs - shots[1].startMs) / 235);
    this.exposure.setAlpha(this.reducedMotion ? 0 : exposure * 0.52);
    const signal = Math.max(0, 1 - Math.abs(elapsedMs - 3260) / 125, 1 - Math.abs(elapsedMs - 3540) / 125);
    this.signal.setAlpha(this.reducedMotion ? 0 : signal * 0.76);
    const spreading = image === "surfacing" && !this.reducedMotion;
    const cloudAlpha = spreading ? (1 - eased) * 0.8 : 0;
    this.clouds[0].setX(768 - 240 * eased).setAlpha(cloudAlpha);
    this.clouds[1].setX(1042 + 256 * eased).setAlpha(cloudAlpha * 0.85);

    this.title.setAlpha(Phaser.Math.Clamp((elapsedMs - titleAtMs) / 360, 0, 1));
  }

  private createMistTexture(): void {
    if (this.textures.exists(mistKey)) return;
    const mist = this.textures.createCanvas(mistKey, 128, 128);
    if (!mist) throw new Error("无法创建天台云雾贴图");
    const gradient = mist.context.createRadialGradient(64, 64, 6, 64, 64, 64);
    gradient.addColorStop(0, "rgba(255,255,255,0.94)");
    gradient.addColorStop(0.48, "rgba(255,255,255,0.46)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    mist.context.fillStyle = gradient;
    mist.context.fillRect(0, 0, 128, 128);
    mist.refresh();
  }

  private readonly finish = (): void => {
    if (this.phase !== "playing") return;
    this.phase = "complete";
    this.drawFrame(durationMs);
    this.skipButton.destroy();
    this.soundtrack.closeAir(240);
    const { width, height } = this.scale.gameSize;
    button(this, width - 143, height - 85, 204, "返回稳定区  [Enter]", this.returnToStable, true);
  };

  private onSkip(event: KeyboardEvent): void {
    if (!event.repeat) this.finish();
  }

  private onReturn(event: KeyboardEvent): void {
    if (!event.repeat) this.returnToStable();
  }

  private readonly returnToStable = (): void => {
    if (this.phase !== "complete") return;
    this.phase = "leaving";
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(sceneKeys.floatingSchool, { ...this.arrival, stage: "stable", stableShopClosed: true });
    });
    this.cameras.main.fadeOut(250, 28, 26, 57);
  };
}
