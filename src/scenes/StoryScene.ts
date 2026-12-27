import type { ExpeditionRun } from "../upgrades/ExpeditionRun";
import Phaser from "phaser";
import { floatingSchool } from "../config/floatingSchool";
import { storyTextures } from "../core/assets";
import type { Point } from "../core/contracts";
import type { SchoolMusic } from "../core/SchoolMusic";
import { chapterOne, rooftopEnding, schoolArrival, skyGardenArrival, stableNodeComms, type StoryEvent } from "../story/chapterOne";
import { StoryAudio } from "../story/StoryAudio";
import { label, palette } from "../ui/academyWidgets";
import { StoryDialogue } from "../ui/StoryDialogue";
import type { FloatingSchoolArrival } from "./FloatingSchoolScene";
import { RooftopEpilogue } from "./RooftopEpilogue";
import { sceneKeys } from "./sceneKeys";

const glyphMs = 35;
const narrationGlyphMs = 75;
const sections = { rooftopEnding, schoolArrival, stableNode: stableNodeComms, gardenArrival: skyGardenArrival };
const backgrounds = {
  ...storyTextures.backgrounds,
  schoolEntrance: floatingSchool.entrance.texture,
  stableNode: floatingSchool.stable.texture,
};
type StoryStart = {
  section?: keyof typeof sections;
  run?: ExpeditionRun;
  music?: SchoolMusic;
  entranceReturn?: Point;
  stableReturn?: Point;
  resumeGarden?: () => void;
};

export class StoryScene extends Phaser.Scene {
  private ending?: RooftopEpilogue;
  private dialogue!: StoryDialogue;
  private soundtrack!: StoryAudio;
  private schoolMusic?: SchoolMusic;
  private background?: Phaser.GameObjects.Image;
  private script: readonly StoryEvent[] = chapterOne;
  private run?: ExpeditionRun;
  private entranceReturn?: Point;
  private stableReturn?: Point;
  private resumeGarden?: () => void;
  private nextIndex = 0;
  private glyphs: string[] | null = null;
  private typed = 0;
  private typingMs = 0;
  private currentGlyphMs = glyphMs;

  constructor() {
    super(sceneKeys.story);
  }

  init({ section, run, music, entranceReturn, stableReturn, resumeGarden }: StoryStart = {}): void {
    this.script = section ? sections[section] : chapterOne;
    this.run = run;
    this.entranceReturn = entranceReturn;
    this.stableReturn = stableReturn;
    this.schoolMusic = music;
    this.resumeGarden = resumeGarden;
  }

  preload(): void {
    StoryAudio.preload(this, this.script !== chapterOne);
  }

  create(): void {
    this.nextIndex = 0;
    this.background = undefined;
    this.glyphs = null;
    const ending = this.script === rooftopEnding;
    this.dialogue = new StoryDialogue(this, ending || this.script === skyGardenArrival);
    this.soundtrack = new StoryAudio(this);
    if (ending) {
      this.ending = new RooftopEpilogue(this, this.finishChapter);
      this.soundtrack.open(0.36);
      this.input.keyboard?.on("keydown-ESC", this.finishChapter)
        .on("keydown-T", this.retry).on("keydown-M", this.menu);
    }
    this.input.on("pointerup", this.confirmPointer, this);
    this.input.keyboard
      ?.on("keydown-ENTER", this.confirm, this)
      .on("keydown-SPACE", this.confirm, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off("pointerup", this.confirmPointer, this);
      this.input.keyboard?.off("keydown-ENTER", this.confirm, this).off("keydown-SPACE", this.confirm, this);
      if (this.ending) {
        this.input.keyboard?.off("keydown-ESC", this.finishChapter)
          .off("keydown-T", this.retry).off("keydown-M", this.menu);
        this.ending = undefined;
      }
      this.soundtrack.destroy();
      this.schoolMusic?.destroy();
      this.schoolMusic = undefined;
      this.run = undefined;
      this.resumeGarden = undefined;
    });
    this.playNext();
  }

  update(_time: number, delta: number): void {
    this.ending?.update(delta);
    if (!this.glyphs || this.typed === this.glyphs.length) return;
    this.typingMs += delta;
    const count = Math.min(this.glyphs.length, Math.floor(this.typingMs / this.currentGlyphMs));
    if (count > this.typed) this.reveal(count);
  }

  private confirm(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) this.advanceLine();
  }

  private confirmPointer(pointer: Phaser.Input.Pointer): void {
    if (pointer.button === 0) this.advanceLine();
  }

  private advanceLine(): void {
    if (!this.glyphs) return;
    if (this.typed < this.glyphs.length) {
      this.reveal(this.glyphs.length);
      return;
    }
    this.glyphs = null;
    this.playNext();
  }

  private reveal(count: number): void {
    if (!this.glyphs) return;
    this.typed = count;
    this.dialogue.setText(this.glyphs.slice(0, count).join(""), count === this.glyphs.length);
  }

  private readonly retry = (event?: KeyboardEvent) => {
    if (!event?.repeat) this.scene.start(sceneKeys.rooftopBattle, { run: this.run, stableReturn: this.stableReturn });
  };

  private readonly menu = (event?: KeyboardEvent) => {
    if (!event?.repeat) this.scene.start(sceneKeys.menu);
  };

  private readonly finishChapter = (event?: KeyboardEvent) => {
    if (event?.repeat || !this.ending || this.ending.complete) return;
    this.glyphs = null;
    this.soundtrack.closeAir(850);
    const ending = this.ending;
    ending.finish(this.retry, this.menu);
    this.dialogue.fadeOut(() => this.input.off("pointerup", this.confirmPointer, this));
  };

  private playNext = (): void => {
    if (this.ending?.complete) return;
    const event = this.script[this.nextIndex++];
    switch (event.type) {
      case "endingShot": {
        const ending = this.ending;
        if (!ending) throw Error("片尾镜头需要第一章战后场景");
        const start = () => {
          if (ending.complete) return;
          ending.show(event);
          this.time.delayedCall(event.durationMs, this.playNext);
        };
        if (event.image === "pickup") this.soundtrack.closeAir(1200);
        if (event.image === "return") this.soundtrack.open(0.26);
        if (event.image === "pickup" || event.image === "return") this.dialogue.fadeOut(start);
        else start();
        break;
      }
      case "background":
        this.changeBackground(event);
        break;
      case "line":
        this.glyphs = Array.from(this.dialogue.show(event.line, event.layout === "compact"));
        this.currentGlyphMs = event.line.kind === "narration" ? narrationGlyphMs : glyphMs;
        this.typed = 0;
        this.typingMs = 0;
        break;
      case "hold":
        this.holdBackground(event);
        break;
      case "connect": {
        const noticeMs = this.soundtrack.notify();
        this.schoolMusic?.notice(this, noticeMs);
        const showTerminal = () => {
          if (!this.ending?.complete) this.dialogue.connect(this.playNext);
        };
        if (event.leadInMs) this.time.delayedCall(event.leadInMs, showTerminal);
        else showTerminal();
        break;
      }
      case "end":
        if (event.destination === "chapterComplete") {
          this.finishChapter();
          break;
        }
        if (event.destination === "gardenBattle") {
          this.dialogue.fadeOut(() => {
            this.resumeGarden?.();
            this.scene.stop();
          });
          break;
        }
        this.soundtrack.close();
        this.dialogue.fadeOut(() => this.fadeToBlack(() => {
          if (event.destination === "skyGarden") {
            this.scene.start(sceneKeys.skyGarden, { fromPrologue: true });
            return;
          }
          const music = this.schoolMusic;
          this.schoolMusic = undefined;
          const arrival: FloatingSchoolArrival = event.destination === "stableNode"
            ? { stage: "stable", stableReturn: this.stableReturn }
            : { stage: "entrance", entranceReturn: this.entranceReturn ?? floatingSchool.entrance.spawn };
          this.scene.start(sceneKeys.floatingSchool, { run: this.run, music, ...arrival });
        }));
        break;
    }
  };

  private changeBackground(event: Extract<StoryEvent, { type: "background" }>): void {
    const camera = this.cameras.main;
    const placeImage = () => {
      const { width, height } = this.scale.gameSize;
      const texture = backgrounds[event.image];
      this.background = this.add.image(width / 2, height / 2, texture)
        .setDisplaySize(width, height).setDepth(-1);
      return this.background;
    };

    if (event.transition === "crossfade") {
      this.dialogue.fadeOut(() => {
        if (event.sound === "campus") this.soundtrack.revealCampus();
        const previous = this.background?.setDepth(-2);
        this.tweens.add({
          targets: placeImage().setAlpha(0), alpha: 1, duration: 580, ease: "Sine.InOut",
          onComplete: () => {
            previous?.destroy();
            this.playNext();
          },
        });
      });
      return;
    }

    const fadeIn = () => {
      this.background?.destroy();
      placeImage();
      if (event.sound === "air") this.soundtrack.open();
      camera.once(Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE, this.playNext);
      camera.fadeIn(520, 10, 21, 40);
    };
    if (event.transition === "fadeThrough") this.fadeToBlack(fadeIn);
    else fadeIn();
  }

  private fadeToBlack(onComplete: () => void): void {
    const camera = this.cameras.main;
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, onComplete);
    camera.fadeOut(390, 10, 21, 40);
  }

  private holdBackground({ durationMs, caption }: Extract<StoryEvent, { type: "hold" }>): void {
    if (!caption) {
      this.time.delayedCall(durationMs, this.playNext);
      return;
    }

    const title = label(this, 80, 594, caption, 40, palette.text, true)
      .setStroke("#173852", 2)
      .setShadow(0, 2, "#10243c", 10, true, true);
    const rule = this.add.rectangle(80, 656, 44, 3, palette.sky).setOrigin(0);
    const overlay = this.add.container(0, 0, [title, rule]).setAlpha(0);
    const fadeMs = Math.min(280, durationMs / 2);
    this.tweens.add({
      targets: overlay, alpha: 1, duration: fadeMs, hold: durationMs - 2 * fadeMs, yoyo: true, ease: "Sine.InOut",
      onComplete: () => {
        overlay.destroy();
        this.playNext();
      },
    });
  }
}
