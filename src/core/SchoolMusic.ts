import Phaser from "phaser";
import { audioMix } from "./AudioMix";
import solaceUrl from "../assets/audio/battle/solace.mp3";

const schoolTrack = "school-solace";
const mix = {
  battleVolume: 0.4,
  restDb: -3,
  dialogueDb: -6,
  noticeDb: -9,
  restFadeMs: 1100,
  dialogueFadeMs: 400,
  battleFadeMs: 1500,
  noticeFadeMs: 80,
  endFadeMs: 450,
};

type LoopSound = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound;
const volumeAt = (db: number): number => mix.battleVolume * 10 ** (db / 20);

export class SchoolMusic {
  static readonly dialogueFadeMs = mix.dialogueFadeMs;
  private readonly manager: Phaser.Sound.BaseSoundManager;
  private track?: LoopSound;
  private fade?: Phaser.Tweens.Tween;
  private paused = false;

  static preload(scene: Phaser.Scene): void {
    if (!scene.cache.audio.exists(schoolTrack)) scene.load.audio(schoolTrack, solaceUrl);
  }

  constructor(scene: Phaser.Scene) {
    this.manager = scene.sound;
    if (!scene.cache.audio.exists(schoolTrack)) return;

    const track = this.manager.add(schoolTrack, { loop: true, volume: 0 });
    if (!(track instanceof Phaser.Sound.WebAudioSound || track instanceof Phaser.Sound.HTML5AudioSound)) {
      track.destroy();
      return;
    }
    audioMix.attach(track, "music", 0);
    this.track = track;
    if (this.manager.locked) this.manager.once(Phaser.Sound.Events.UNLOCKED, this.play);
    else this.play();
  }

  rest(scene: Phaser.Scene): void {
    this.ramp(scene, volumeAt(mix.restDb), mix.restFadeMs);
  }

  dialogue(scene: Phaser.Scene): void {
    this.ramp(scene, volumeAt(mix.dialogueDb), mix.dialogueFadeMs);
  }

  notice(scene: Phaser.Scene, durationMs: number): void {
    const track = this.track;
    if (!track || durationMs <= 0) return;
    this.clearFade();
    const fader = audioMix.fader(track);
    fader.volume = volumeAt(mix.dialogueDb);
    this.fade = scene.tweens.add({
      targets: fader, volume: volumeAt(mix.noticeDb), duration: mix.noticeFadeMs,
      hold: Math.max(0, durationMs - mix.noticeFadeMs), yoyo: true,
    });
  }

  battle(scene: Phaser.Scene): void {
    this.ramp(scene, mix.battleVolume, mix.battleFadeMs);
  }

  finish(scene: Phaser.Scene): void {
    this.ramp(scene, 0, mix.endFadeMs, () => this.destroy());
  }

  pause(): void {
    this.paused = true;
    this.track?.pause();
  }

  resume(): void {
    this.paused = false;
    if (this.track?.isPaused) this.track.resume();
    else if (!this.manager.locked) this.play();
  }

  destroy(): void {
    this.manager.off(Phaser.Sound.Events.UNLOCKED, this.play);
    this.clearFade();
    this.track?.destroy();
    this.track = undefined;
  }

  private readonly play = (): void => {
    if (!this.paused && this.track && !this.track.isPlaying) this.track.play();
  };

  private clearFade(): void {
    if (this.fade && !this.fade.isDestroyed()) this.fade.remove();
    this.fade = undefined;
  }

  private ramp(scene: Phaser.Scene, volume: number, duration: number, done?: () => void): void {
    if (!this.track) return;
    this.clearFade();
    this.fade = scene.tweens.add({
      targets: audioMix.fader(this.track), volume, duration, ease: "Sine.InOut",
      onComplete: () => {
        this.fade = undefined;
        done?.();
      },
    });
  }
}
