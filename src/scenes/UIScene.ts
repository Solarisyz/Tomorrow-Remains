import Phaser from "phaser";
import { restartKey } from "../core/keyBindings";
import { TrainingHud } from "../ui/TrainingHud";
import { DebugPanel } from "../ui/DebugPanel";
import { button } from "../ui/academyWidgets";
import type { GameScene } from "./GameScene";
import { sceneKeys } from "./sceneKeys";

export class UIScene extends Phaser.Scene {
  private gameplay!: GameScene;
  private debug!: DebugPanel;

  constructor() {
    super(sceneKeys.ui);
  }

  create({ gameplay }: { gameplay: GameScene }): void {
    this.gameplay = gameplay;
    const hud = new TrainingHud(this);
    this.debug = new DebugPanel(this);
    hud.showHealth(gameplay.playerHealth);
    hud.showCharacter(gameplay.player.character);

    const keyboard = this.input.keyboard!;
    const switchCharacter = () => hud.showCharacter(gameplay.switchCharacter());
    keyboard.addKey("C").on("down", switchCharacter);
    button(this, 990, 64, 148, "切换角色 · C", switchCharacter);
    keyboard.addKey("ESC").on("down", () => gameplay.togglePause());
    keyboard.addKey(restartKey).on("down", () => gameplay.restartTraining());
    keyboard.addKey("R").on("down", () => {
      gameplay.resetTargets();
    });
    let paused = false;
    const pauseNote = this.add.text(640, 73, "调试暂停   ·   Esc 继续", {
      fontFamily: "Microsoft YaHei", fontSize: "16px", color: "#ffda85", backgroundColor: "#101927",
      padding: { x: 12, y: 6 },
    }).setOrigin(0.5).setVisible(false);
    const syncPause = () => {
      hud.showPaused(paused && !this.debug.visible);
      pauseNote.setVisible(paused && this.debug.visible);
    };
    const toggleDebug = () => {
      this.debug.toggle();
      syncPause();
    };
    keyboard.addKey("F3").on("down", toggleDebug);
    keyboard.addKey("F2").on("down", toggleDebug);
    const returnToMenu = () => {
      gameplay.leaveTraining();
      this.scene.start(sceneKeys.menu);
    };
    keyboard.addKey("M").on("down", returnToMenu);
    button(this, 1154, 64, 140, "返回菜单 · M", returnToMenu);
    const offHealth = gameplay.gameEvents.on("player:health", (health) => hud.showHealth(health));
    const offPause = gameplay.gameEvents.on("pause:changed", (value) => { paused = value; syncPause(); });
    // UI 场景可能先于玩法场景更新，等本帧战斗结算后再绘制判定。
    this.game.events.on(Phaser.Core.Events.POST_STEP, this.updateDebug, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.POST_STEP, this.updateDebug, this);
      offHealth();
      offPause();
    });
  }

  private updateDebug(time: number): void {
    this.debug.update(
      time, this.game.loop.actualFps, this.gameplay.player.position,
      this.gameplay.physics.world.bounds, this.gameplay.collisionBodies, this.gameplay.combat, this.gameplay.targets[0], this.gameplay.lastHit,
    );
  }
}
