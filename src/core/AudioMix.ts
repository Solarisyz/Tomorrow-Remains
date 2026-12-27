export type AudioChannel = "music" | "effects";
interface Sound {
  volume?: number;
  once(event: "destroy", handler: () => void): unknown;
}

// 补间读写原始音量，只有写入 Phaser 时才乘玩家设置，静音期间也能继续淡入淡出。
export class AudioMix {
  private readonly gains = { music: 1, effects: 1 };
  private readonly tracks = new Map<Sound, { channel: AudioChannel; volume: number; apply(): void }>();

  set(channel: AudioChannel, gain: number) {
    this.gains[channel] = Math.max(0, Math.min(1, gain));
    for (const track of this.tracks.values()) {
      if (track.channel === channel) track.apply();
    }
  }

  attach(sound: Sound, channel: AudioChannel, initial: number) {
    const gains = this.gains;
    const tracks = this.tracks;
    let base = initial;
    const track = {
      channel,
      get volume() { return base; },
      set volume(value: number) {
        base = value;
        this.apply();
      },
      apply() {
        if (tracks.get(sound) === this && "volume" in sound) sound.volume = base * gains[channel];
      },
    };
    tracks.set(sound, track);
    sound.once("destroy", () => tracks.delete(sound));
    track.apply();
  }

  fader(sound: Sound) {
    const track = this.tracks.get(sound);
    if (!track) throw Error("未注册的音轨");
    return track;
  }
}

export const audioMix = new AudioMix();
