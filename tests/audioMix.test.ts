import { expect, it } from "vitest";
import { AudioMix } from "../src/core/AudioMix";
import { savedPercent } from "../src/ui/masterVolume";

function voice() {
  let release: () => void;
  return {
    volume: 1,
    once(event: "destroy", handler: () => void) {
      expect(event).toBe("destroy");
      release = handler;
    },
    destroy() { release(); },
  };
}

it("音乐与音效独立调节，已播放和随后创建的声音都沿用所属分组的设置", () => {
  const mix = new AudioMix();
  const music = voice(), hit = voice(), bell = voice();
  mix.set("music", 0.5);
  mix.attach(music, "music", 0.4);
  mix.attach(hit, "effects", 0.48);
  mix.set("effects", 0);
  mix.attach(bell, "effects", 0.92);
  expect([music.volume, hit.volume, bell.volume]).toEqual([0.2, 0, 0]);
  mix.set("music", 0);
  mix.set("effects", 0.5);
  expect([music.volume, hit.volume, bell.volume]).toEqual([0, 0.24, 0.46]);
});

it("静音时淡入淡出继续推进，恢复时按当前进度混音，销毁后停止写入", () => {
  const mix = new AudioMix();
  const music = voice();
  mix.attach(music, "music", 0.4);
  const fade = mix.fader(music);
  mix.set("music", 0);
  fade.volume = 0.2;
  expect(music.volume).toBe(0);
  mix.set("music", 0.5);
  expect(music.volume).toBe(0.1);
  music.destroy();
  mix.set("music", 1);
  fade.volume = 0.4;
  expect(music.volume).toBe(0.1);
  expect(() => mix.fader(music)).toThrow();
});

it("没有单项偏好时沿用旧音量，保留静音并限制异常值", () => {
  const previous = savedPercent("37");
  expect(savedPercent(null, previous)).toBe(37);
  expect(savedPercent("0", previous)).toBe(0);
  expect(savedPercent("bad", previous)).toBe(37);
  expect(savedPercent("120")).toBe(100);
  expect(savedPercent("-15")).toBe(0);
});
