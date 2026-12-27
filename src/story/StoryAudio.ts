import Phaser from "phaser";
import { audioMix } from "../core/AudioMix";
import openingAirUrl from "../assets/audio/story/opening-air.mp3";
import schoolBellUrl from "../assets/audio/story/school-bell.mp3";
import campusAfternoonUrl from "../assets/audio/story/campus-afternoon.mp3";
import phoneNoticeUrl from "../assets/audio/story/phone-notice.mp3";

const tracks = {
  air: { key: "story-opening-air", url: openingAirUrl },
  bell: { key: "story-school-bell", url: schoolBellUrl },
  music: { key: "story-campus-afternoon", url: campusAfternoonUrl },
  notice: { key: "story-phone-notice", url: phoneNoticeUrl },
};

const musicDelayMs = 5700;

export class StoryAudio {
  private readonly playing = new Set<Phaser.Sound.BaseSound>();
  private air?: Phaser.Sound.BaseSound;
  private music?: Phaser.Sound.BaseSound;

  static preload(scene: Phaser.Scene, noticeOnly = false): void {
    for (const { key, url } of noticeOnly ? [tracks.notice] : Object.values(tracks)) {
      if (!scene.cache.audio.exists(key)) scene.load.audio(key, url);
    }
  }

  static preloadAir(scene: Phaser.Scene): void {
    const { key, url } = tracks.air;
    if (!scene.cache.audio.exists(key)) scene.load.audio(key, url);
  }

  constructor(private readonly scene: Phaser.Scene) {}

  open(volume = 0.8): void {
    this.air = this.play(tracks.air.key, { loop: true, volume: 0 });
    this.fade(this.air, volume, 900);
  }

  closeAir(duration = 380): void {
    const air = this.air;
    this.air = undefined;
    this.fade(air, 0, duration, () => this.release(air));
  }

  revealCampus(): void {
    this.closeAir();
    this.play(tracks.bell.key, { volume: 0.92 });
    this.scene.time.delayedCall(musicDelayMs, () => {
      this.music = this.play(tracks.music.key, { loop: true, volume: 0 });
      this.fade(this.music, 0.24, 540);
    });
  }

  notify(): number {
    const notice = this.play(tracks.notice.key, { volume: 0.78 });
    return (notice?.duration ?? 0) * 1000;
  }

  close(): void {
    this.fade(this.music, 0, 460);
  }

  destroy(): void {
    for (const sound of this.playing) sound.destroy();
    this.playing.clear();
  }

  private play(key: string, config: Phaser.Types.Sound.SoundConfig): Phaser.Sound.BaseSound | undefined {
    if (this.scene.sound.locked || !this.scene.cache.audio.exists(key)) return;

    const sound = this.scene.sound.add(key, config);
    audioMix.attach(sound, key === tracks.music.key ? "music" : "effects", config.volume ?? 1);
    this.playing.add(sound);
    if (!config.loop) sound.once(Phaser.Sound.Events.COMPLETE, () => this.release(sound));
    if (sound.play()) return sound;
    this.release(sound);
  }

  private fade(sound: Phaser.Sound.BaseSound | undefined, volume: number, duration: number, onComplete?: () => void): void {
    if (sound) {
      const fader = audioMix.fader(sound);
      this.scene.tweens.killTweensOf(fader);
      this.scene.tweens.add({ targets: fader, volume, duration, onComplete });
    }
  }

  private release(sound?: Phaser.Sound.BaseSound): void {
    if (sound && this.playing.delete(sound)) sound.destroy();
  }
}
