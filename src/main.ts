import Phaser from "phaser";
import config from "./config/game.json";
import { BootScene } from "./scenes/BootScene";
import { MenuScene } from "./scenes/MenuScene";
import { StoryScene } from "./scenes/StoryScene";
import { SkyGardenScene } from "./scenes/SkyGardenScene";
import { FloatingSchoolScene } from "./scenes/FloatingSchoolScene";
import { RooftopBattleScene } from "./scenes/RooftopBattleScene";
import { RooftopIntroScene } from "./scenes/RooftopIntroScene";
import { AcademyScene } from "./scenes/AcademyScene";
import { GameScene } from "./scenes/GameScene";
import { UIScene } from "./scenes/UIScene";
import { bindVolumeControls } from "./ui/masterVolume";
import "./style.css";

const { width, height } = config.viewport;

export const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width,
  height,
  backgroundColor: "#0e1521",
  disableContextMenu: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  fps: { target: 60 },
  physics: { default: "arcade", arcade: { fps: 60 } },
  scene: [
    BootScene, StoryScene, MenuScene, GameScene, UIScene, AcademyScene,
    SkyGardenScene, FloatingSchoolScene, RooftopIntroScene, RooftopBattleScene,
  ],
});

const unbindVolumeControls = bindVolumeControls();
game.events.once(Phaser.Core.Events.DESTROY, unbindVolumeControls);

if (import.meta.hot) import.meta.hot.dispose(() => {
  unbindVolumeControls();
  game.destroy(true);
});
