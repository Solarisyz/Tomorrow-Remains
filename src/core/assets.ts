import type Phaser from "phaser";
import dodgeUrl from "../assets/characters/e/dodge.png";
import verticalAttackUrl from "../assets/characters/e/vertical-attack.png";
import attackUrl from "../assets/characters/e/attack.png";
import playerUrl from "../assets/trainee.png";
import swordUrl from "../assets/weapons/arc-sword.png";
import academyUrl from "../assets/levels/academy-plaza.png";
import dummyUrl from "../assets/training-dummy.png";
import hitUrl from "../assets/wood-hit.wav";

const [characterEIdleUrl] = Object.values(import.meta.glob<string>(
  "../assets/characters/e/idle.png",
  { eager: true, query: "?url", import: "default" },
));
const [characterEIdle8Url] = Object.values(import.meta.glob<string>(
  "../assets/characters/e/idle-8.png",
  { eager: true, query: "?url", import: "default" },
));

const [runUrl] = Object.values(import.meta.glob<string>(
  "../assets/characters/e/run.png",
  { eager: true, query: "?url", import: "default" },
));

export const characterEFrameSize = 512;
export const runFrameSize = 256;

export const textures = {
  room: "training-room",
  academy: "academy-plaza",
  player: "trainee",
  characterEIdle: "character-e-idle",
  characterEIdle8: "character-e-idle-8",
  characterEDodge: "character-e-dodge",
  characterEVerticalAttack: "character-e-vertical-attack",
  characterEAttack: "character-e-attack",
  characterERun: "character-e-run",
  sword: "training-sword",
  dummy: "training-dummy",
} as const;

export const sounds = { woodHit: "wood-hit" } as const;
export type SoundKey = typeof sounds[keyof typeof sounds];

export function preloadAssets(loader: Phaser.Loader.LoaderPlugin): void {
  loader.image(textures.characterEDodge, dodgeUrl);
  loader.image(textures.characterEVerticalAttack, verticalAttackUrl);
  loader.image(textures.characterEAttack, attackUrl);
  loader.image(textures.player, playerUrl);
  loader.image(textures.academy, academyUrl);
  if (characterEIdle8Url) {
    loader.spritesheet(textures.characterEIdle8, characterEIdle8Url, {
      frameWidth: characterEFrameSize, frameHeight: characterEFrameSize,
    });
  } else if (characterEIdleUrl) {
    loader.image(textures.characterEIdle, characterEIdleUrl);
  }
  if (runUrl) {
    loader.spritesheet(textures.characterERun, runUrl, {
      frameWidth: runFrameSize, frameHeight: runFrameSize,
    });
  }
  loader.image(textures.sword, swordUrl);
  loader.image(textures.dummy, dummyUrl);
  loader.audio(sounds.woodHit, hitUrl);
}
