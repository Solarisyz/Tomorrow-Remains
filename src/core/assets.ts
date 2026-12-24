import type Phaser from "phaser";
import playerUrl from "../assets/trainee.png";
import swordUrl from "../assets/weapons/arc-sword.png";
import academyUrl from "../assets/levels/academy-plaza.png";
import dummyUrl from "../assets/training-dummy.png";
import hitUrl from "../assets/wood-hit.wav";
import openingUrl from "../../art/reference/background/01-opening.png";
import cityAcademyUrl from "../../art/reference/background/02-city-academy.png";
import clubroomUrl from "../../art/reference/background/03-clubroom.png";
import rinPortraitUrl from "../../art/reference/character portrait/cp01.png";
import mahoPortraitUrl from "../assets/characters/story/maho-comms-clean.png";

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
  characterERun: "character-e-run",
  sword: "training-sword",
  dummy: "training-dummy",
} as const;

export const sounds = { woodHit: "wood-hit" } as const;
export type SoundKey = typeof sounds[keyof typeof sounds];

export const storyTextures = {
  backgrounds: { opening: "story-opening", city: "story-city", clubroom: "story-clubroom" },
  portraits: { rin: "story-rin", maho: "story-maho" },
} as const;

export function preloadAssets(loader: Phaser.Loader.LoaderPlugin): void {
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
  loader.image(storyTextures.backgrounds.opening, openingUrl);
  loader.image(storyTextures.backgrounds.city, cityAcademyUrl);
  loader.image(storyTextures.backgrounds.clubroom, clubroomUrl);
  loader.image(storyTextures.portraits.rin, rinPortraitUrl);
  loader.image(storyTextures.portraits.maho, mahoPortraitUrl);
}
