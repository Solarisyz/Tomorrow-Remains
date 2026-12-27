import type Phaser from "phaser";
import { cueVolumes, type CombatCue } from "../combat/CombatCues";
import dodgeUrl from "../assets/characters/e/dodge.png";
import hurtUrl from "../assets/characters/e/hurt.png";
import dashUrl from "../assets/characters/e/dash.png";
import verticalAttackUrl from "../assets/characters/e/vertical-attack.png";
import attackUrl from "../assets/characters/e/attack.png";
import shionIdleUrl from "../assets/characters/shion/idle-8.png";
import shionRunUrl from "../assets/characters/shion/run.png";
import shionAttackUrl from "../assets/characters/shion/attack.png";
import shionVerticalAttackUrl from "../assets/characters/shion/vertical-attack.png";
import shionDodgeUrl from "../assets/characters/shion/dodge.png";
import shionPortraitUrl from "../assets/characters/shion/portrait.png";
import skylineUrl from "../assets/ui/skyline.png";
import playerUrl from "../assets/trainee.png";
import swordUrl from "../assets/weapons/arc-sword.png";
import academyUrl from "../assets/levels/academy-plaza.png";
import gardenSkyUrl from "../assets/levels/garden-sky.png";
import gardenDrifterUrl from "../assets/levels/garden-drifter-views.png";
import gardenShardfangUrl from "../assets/levels/garden-shardfang-views.png";
import gardenBellflowerUrl from "../assets/levels/garden-bellflower-views.png";
import schoolPrismGuardUrl from "../assets/levels/school-prism-guard-views.png";
import gardenFixturesUrl from "../assets/levels/garden-fixtures.png";
import dummyUrl from "../assets/training-dummy.png";
import hitUrl from "../assets/wood-hit.wav";
import openingUrl from "../../art/reference/background/chapter-01-opening.png";
import cityAcademyUrl from "../../art/reference/background/chapter-02-city-academy.png";
import clubroomUrl from "../../art/reference/background/03-clubroom.png";
import gardenViewUrl from "../../art/reference/background/04-garden.png";
import rinPortraitUrl from "../../art/reference/character portrait/cp01.png";
import mahoPortraitUrl from "../assets/characters/story/maho-comms-clean.png";
import type { GardenMonsterKind } from "../config/skyGarden";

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

export const shionTextures = {
  idle: "shion-idle-8", run: "shion-run", attack: "shion-attack",
  verticalAttack: "shion-vertical-attack", dodge: "shion-dodge", portrait: "shion-training-portrait",
} as const;

export const textures = {
  skyline: "skyline", skylineSource: "skyline-source",
  room: "training-room",
  academy: "academy-plaza",
  gardenSky: "garden-sky",
  gardenView: "garden-view",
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

type GardenMonsterView = "front" | "side" | "back";
type GardenMonsterFrame = readonly [
  x: number, y: number, width: number, height: number, anchorX: number, anchorY: number,
];
type GardenMonsterArt = {
  key: string;
  url: string;
  sideFacing: "left" | "right";
  scale: number;
  shadowWidth: number;
  barOffset: number;
  frames: Record<GardenMonsterView, GardenMonsterFrame>;
};

// 裁切和锚点用原图像素，锚点相对裁切左上角。比例在同一异种的各方向间共用。
export const gardenMonsterTextureScale = 0.25;
export const gardenMonsterArt = {
  d: {
    key: "garden-drifter-views", url: gardenDrifterUrl, sideFacing: "right",
    scale: 0.102, shadowWidth: 39, barOffset: 43,
    frames: {
      front: [17, 291, 497, 402, 247, 398],
      side: [562, 290, 379, 404, 210, 400],
      back: [1006, 291, 510, 403, 253, 399],
    },
  },
  s: {
    key: "garden-shardfang-views", url: gardenShardfangUrl, sideFacing: "left",
    scale: 0.132, shadowWidth: 45, barOffset: 63,
    frames: {
      front: [29, 277, 434, 456, 216, 452],
      side: [468, 316, 591, 399, 322, 395],
      back: [1061, 275, 442, 459, 222, 455],
    },
  },
  b: {
    key: "garden-bellflower-views", url: gardenBellflowerUrl, sideFacing: "left",
    scale: 0.119, shadowWidth: 54, barOffset: 76,
    frames: {
      front: [25, 177, 518, 635, 246, 631],
      side: [543, 179, 414, 633, 174, 629],
      back: [977, 171, 537, 641, 280, 637],
    },
  },
  p: {
    key: "school-prism-guard-views", url: schoolPrismGuardUrl, sideFacing: "left",
    scale: 0.112, shadowWidth: 62, barOffset: 80,
    frames: {
      front: [0, 0, 724, 724, 369, 690],
      side: [724, 0, 724, 724, 330, 684],
      back: [1448, 0, 724, 724, 340, 690],
    },
  },
} as const satisfies Record<GardenMonsterKind, GardenMonsterArt>;

export const sounds = { woodHit: "wood-hit", skyGardenCombat: "sky-garden-combat" } as const;
const combatClips = import.meta.glob<string>("../assets/audio/combat/*.wav", {
  eager: true, query: "?url", import: "default",
});
export type SoundKey = typeof sounds[keyof typeof sounds] | `combat-${Exclude<CombatCue, "woodHit">}`;

export const storyTextures = {
  backgrounds: { opening: "story-opening", city: "story-city", clubroom: "story-clubroom" },
  portraits: { rin: "story-rin", maho: "story-maho" },
} as const;

export const trainingCharacters = {
  rin: { name: "朝雾凛", portrait: storyTextures.portraits.rin },
  shion: { name: "结城紫苑", portrait: shionTextures.portrait },
} as const;

export type PlayerCharacter = keyof typeof trainingCharacters;

export function preloadTrainingCharacters(scene: Phaser.Scene): void {
  const sheets = [
    [shionTextures.idle, shionIdleUrl, characterEFrameSize],
    [shionTextures.run, shionRunUrl, runFrameSize],
    [shionTextures.attack, shionAttackUrl, runFrameSize],
    [shionTextures.verticalAttack, shionVerticalAttackUrl, runFrameSize],
    [shionTextures.dodge, shionDodgeUrl, runFrameSize],
  ] as const;
  for (const [key, url, size] of sheets) {
    if (!scene.textures.exists(key)) scene.load.spritesheet(key, url, { frameWidth: size, frameHeight: size });
  }
  if (!scene.textures.exists(shionTextures.portrait)) scene.load.image(shionTextures.portrait, shionPortraitUrl);
}

export function preloadAssets(loader: Phaser.Loader.LoaderPlugin): void {
  loader.image(textures.characterEDodge, dodgeUrl);
  loader.image(textures.characterEVerticalAttack, verticalAttackUrl);
  loader.image(textures.characterEHurt, hurtUrl);
  loader.image(textures.characterEDash, dashUrl);
  loader.image(textures.characterEAttack, attackUrl);
  loader.image(textures.player, playerUrl);
  loader.image(textures.academy, academyUrl);
  loader.image(textures.gardenSky, gardenSkyUrl);
  loader.image(textures.skylineSource, skylineUrl);
  loader.image(textures.gardenView, gardenViewUrl);
  for (const { key, url } of Object.values(gardenMonsterArt)) loader.image(`${key}-source`, url);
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
  for (const key of Object.keys(cueVolumes)) {
    if (key === "woodHit") continue;
    const url = combatClips[`../assets/audio/combat/${key}.wav`];
    if (!url) throw Error(`缺少战斗音效 ${key}`);
    loader.audio(`combat-${key}`, url);
  }
  loader.image(storyTextures.backgrounds.opening, openingUrl);
  loader.image(storyTextures.backgrounds.city, cityAcademyUrl);
  loader.image(storyTextures.backgrounds.clubroom, clubroomUrl);
  loader.image(storyTextures.portraits.rin, rinPortraitUrl);
  loader.image(storyTextures.portraits.maho, mahoPortraitUrl);
}

export function registerGardenFrames(manager: Phaser.Textures.TextureManager): void {
  const scale = gardenMonsterTextureScale;
  for (const { key, frames } of Object.values(gardenMonsterArt)) {
    const sourceKey = `${key}-source`;
    const image = manager.get(sourceKey).getSourceImage() as HTMLImageElement;
    // 先高质量缩到接近战斗尺寸，避免原图直接缩至几十像素时的细边闪烁。
    const sheet = manager.createCanvas(key, image.width * scale, image.height * scale);
    if (!sheet) throw new Error(`无法创建异种贴图 ${key}`);
    sheet.context.imageSmoothingQuality = "high";
    sheet.context.drawImage(image, 0, 0, sheet.width, sheet.height);
    sheet.refresh();
    manager.remove(sourceKey);
    for (const [name, [x, y, width, height, anchorX, anchorY]] of Object.entries(frames)) {
      const left = Math.floor(x * scale);
      const top = Math.floor(y * scale);
      const frame = sheet.add(name, 0, left, top,
        Math.ceil((x + width) * scale) - left, Math.ceil((y + height) * scale) - top);
      if (!frame) throw new Error(`无法注册异种贴图帧 ${key}/${name}`);
      frame.customPivot = true;
      frame.pivotX = ((x + anchorX) * scale - left) / frame.cutWidth;
      frame.pivotY = ((y + anchorY) * scale - top) / frame.cutHeight;
    }
  }

  const fixtures = manager.get(textures.gardenFixtures);
  fixtures.add("flowers", 0, 602, 100, 306, 322);
  fixtures.add("vending", 0, 162, 523, 228, 448);
  fixtures.add("crystals", 0, 603, 536, 301, 389);
}
