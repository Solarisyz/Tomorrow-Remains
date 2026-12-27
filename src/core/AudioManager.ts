import Phaser from "phaser";
import { audioMix, type AudioChannel } from "./AudioMix";
import type { SoundKey } from "./assets";

export class AudioManager {
  private readonly active = new Set<Phaser.Sound.BaseSound>();

  constructor(private readonly scene: Phaser.Scene, private readonly channel: AudioChannel = "effects") {}

  play(key: SoundKey, volume: number, loop = false): Phaser.Sound.BaseSound | undefined {
    if (this.scene.sound.locked || !this.scene.cache.audio.exists(key)) return;

    const sound = this.scene.sound.add(key, { volume, loop });
    audioMix.attach(sound, this.channel, volume);
    const release = () => {
      this.active.delete(sound);
      sound.destroy();
    };
    sound.once(Phaser.Sound.Events.COMPLETE, release);
    this.active.add(sound);
    if (sound.play()) return sound;
    release();
  }

  destroy(): void {
    for (const sound of this.active) sound.destroy();
    this.active.clear();
  }
}
