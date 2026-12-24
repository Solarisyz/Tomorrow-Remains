import type Phaser from "phaser";
import playerUrl from "../assets/trainee.png";
import swordUrl from "../assets/training-sword.png";
import dummyUrl from "../assets/training-dummy.png";
import hitUrl from "../assets/wood-hit.wav";
import academyUrl from "../assets/levels/academy-plaza.png";

const [characterEIdleUrl] = Object.values(import.meta.glob<string>(
  "../assets/characters/e/idle.png",
  { eager: true, query: "?url", import: "default" },
));

export const textures = {
  room: "training-room",
  academy: "academy-plaza",
  player: "trainee",
  characterEIdle: "character-e-idle",
  sword: "training-sword",
  dummy: "training-dummy",
} as const;

export const sounds = { woodHit: "wood-hit" } as const;
export type SoundKey = typeof sounds[keyof typeof sounds];

export function preloadAssets(loader: Phaser.Loader.LoaderPlugin): void {
  loader.image(textures.player, playerUrl);
  loader.image(textures.academy, academyUrl);
  if (characterEIdleUrl) loader.image(textures.characterEIdle, characterEIdleUrl);
  loader.image(textures.sword, swordUrl);
  loader.image(textures.dummy, dummyUrl);
  loader.audio(sounds.woodHit, hitUrl);
}
