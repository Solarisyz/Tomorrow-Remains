import Phaser from "phaser";
import config from "./config/game.json";
import { BootScene } from "./scenes/BootScene";
import { GameScene } from "./scenes/GameScene";
import { UIScene } from "./scenes/UIScene";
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
  scene: [BootScene, GameScene, UIScene],
});

if (import.meta.hot) import.meta.hot.dispose(() => game.destroy(true));
