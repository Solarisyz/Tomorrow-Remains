import type Phaser from "phaser";
import dodgeUrl from "../assets/characters/e/dodge.png";
import hurtUrl from "../assets/characters/e/hurt.png";
import dashUrl from "../assets/characters/e/dash.png";
import verticalAttackUrl from "../assets/characters/e/vertical-attack.png";
import attackUrl from "../assets/characters/e/attack.png";
import playerUrl from "../assets/trainee.png";
import swordUrl from "../assets/weapons/arc-sword.png";
import academyUrl from "../assets/levels/academy-plaza.png";
import gardenSkyUrl from "../assets/levels/garden-sky.png";
import gardenMonstersUrl from "../assets/levels/garden-monsters.png";
import gardenFixturesUrl from "../assets/levels/garden-fixtures.png";
import dummyUrl from "../assets/training-dummy.png";
import hitUrl from "../assets/wood-hit.wav";
import openingUrl from "../../art/reference/background/chapter-01-opening.png";
import cityAcademyUrl from "../../art/reference/background/chapter-02-city-academy.png";
import clubroomUrl from "../../art/reference/background/03-clubroom.png";
import gardenViewUrl from "../../art/reference/background/04-garden.png";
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
  gardenSky: "garden-sky",
  gardenView: "garden-view",
  gardenMonsters: "garden-monsters",
  gardenFixtures: "garden-fixtures",
  player: "trainee",
  characterEIdle: "character-e-idle",
  characterEIdle8: "character-e-idle-8",
  characterEDodge: "character-e-dodge",
  characterEVerticalAttack: "character-e-vertical-attack",
  characterEHurt: "character-e-hurt",
  characterEDash: "character-e-dash",
  characterEAttack: "character-e-attack",
  characterERun: "character-e-run",
  sword: "training-sword",
  dummy: "training-dummy",
} as const;

export const sounds = { woodHit: "wood-hit", skyGardenCombat: "sky-garden-combat" } as const;
export type SoundKey = typeof sounds[keyof typeof sounds];

export const storyTextures = {
  backgrounds: { opening: "story-opening", city: "story-city", clubroom: "story-clubroom" },
  portraits: { rin: "story-rin", maho: "story-maho" },
} as const;

export function preloadAssets(loader: Phaser.Loader.LoaderPlugin): void {
  loader.image(textures.characterEDodge, dodgeUrl);
  loader.image(textures.characterEVerticalAttack, verticalAttackUrl);
  loader.image(textures.characterEHurt, hurtUrl);
  loader.image(textures.characterEDash, dashUrl);
  loader.image(textures.characterEAttack, attackUrl);
  loader.image(textures.player, playerUrl);
  loader.image(textures.academy, academyUrl);
  loader.image(textures.gardenSky, gardenSkyUrl);
  loader.image(textures.gardenView, gardenViewUrl);
  loader.image(textures.gardenMonsters, gardenMonstersUrl);
  loader.image(textures.gardenFixtures, gardenFixturesUrl);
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

export function registerGardenFrames(manager: Phaser.Textures.TextureManager): void {
  const sheet = manager.get(textures.gardenMonsters);
  sheet.add("drifter", 0, 0, 270, 511, 444);
  sheet.add("shardfang", 0, 562, 164, 406, 644);
  sheet.add("bellflower", 0, 973, 164, 563, 640);

  const fixtures = manager.get(textures.gardenFixtures);
  fixtures.add("flowers", 0, 602, 100, 306, 322);
  fixtures.add("vending", 0, 162, 523, 228, 448);
  fixtures.add("crystals", 0, 603, 536, 301, 389);
}
