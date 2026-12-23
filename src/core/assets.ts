import type Phaser from "phaser";
import playerUrl from "../assets/trainee.png";
import swordUrl from "../assets/training-sword.png";
import dummyUrl from "../assets/training-dummy.png";
import hitUrl from "../assets/wood-hit.wav";

export const textures = {
  room: "training-room",
  player: "trainee",
  sword: "training-sword",
  dummy: "training-dummy",
} as const;

export const sounds = { woodHit: "wood-hit" } as const;
export type SoundKey = typeof sounds[keyof typeof sounds];

export function preloadAssets(loader: Phaser.Loader.LoaderPlugin): void {
  loader.image(textures.player, playerUrl);
  loader.image(textures.sword, swordUrl);
  loader.image(textures.dummy, dummyUrl);
  loader.audio(sounds.woodHit, hitUrl);
}
