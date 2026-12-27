import Phaser from "phaser";
import { linked } from "../config/resonance";
import { buildSheet } from "../ui/BuildSheet";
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
    const hud = new TrainingHud(this, (index, action) => gameplay.adjustSkill(index, action));
    this.debug = new DebugPanel(this);
    hud.showHealth(gameplay.playerHealth);
    hud.showCharacter(gameplay.player.character);

    const keyboard = this.input.keyboard!;
    const switchCharacter = () => hud.showCharacter(gameplay.switchCharacter());
    keyboard.addKey("C").on("down", switchCharacter);
    button(this, 990, 64, 148, "切换角色 · C", switchCharacter);
    let sheet: Phaser.GameObjects.Container | undefined;
    const closeSheet = () => {
      sheet?.destroy();
      sheet = undefined;
      gameplay.togglePause();
    };
    const edit = () => {
      if (sheet) return closeSheet();
      if (paused || gameplay.combat.state !== "idle") return;
      sheet = buildSheet(this,gameplay.training,closeSheet,{
        get tough() { return gameplay.tough; },
        set tough(value) { gameplay.tough = value; },
        reset: () => gameplay.applyTrainingChanges(),
      });
      gameplay.togglePause();
    };
    keyboard.addKey("B").on("down",edit);
    const build = button(this,1149,662,150,"构筑调试 · B",edit,true);
    keyboard.addKey("ESC").on("down", () => sheet ? closeSheet() : gameplay.togglePause());
    keyboard.addKey(restartKey).on("down", () => gameplay.restartTraining());
    keyboard.addKey("R").on("down", () => {
      gameplay.resetTargets();
    });
    let paused = false;
    const pauseNote = this.add.text(640, 135, "调试暂停   ·   Esc 继续", {
      fontFamily: "Microsoft YaHei", fontSize: "16px", color: "#ffda85", backgroundColor: "#101927",
      padding: { x: 12, y: 6 },
    }).setOrigin(0.5).setVisible(false);
    const syncPause = () => {
      hud.showPaused(paused && !sheet && !this.debug.visible);
      pauseNote.setVisible(paused && !sheet && this.debug.visible);
    };
    const toggleDebug = () => {
      this.debug.toggle();
      syncPause();
    };
    keyboard.addKey("F3").on("down", toggleDebug);
    keyboard.addKey("F2").on("down", toggleDebug);
    const returnToMenu = () => {
      const origin = gameplay.trial?.origin;
      gameplay.leaveTraining();
      if (origin) {
        this.scene.wake(origin);
        this.scene.stop();
      } else this.scene.start(sceneKeys.menu);
    };
    keyboard.addKey("M").on("down", returnToMenu);
    button(this, 1154, 64, 140, gameplay.trial ? "返回商店 · M" : "返回菜单 · M", returnToMenu);
    const refreshSkills = () => {
      const ready = !paused && gameplay.combat.state === "idle";
      build.setAlpha(ready ? 1 : 0.45);
      hud.showCombo(linked(gameplay.training.ranks,"rush"));
      hud.showSkills(gameplay.combat.run.slots, ready);
    };
    refreshSkills();
    this.events.on(Phaser.Scenes.Events.UPDATE, refreshSkills);
    const offHealth = gameplay.gameEvents.on("player:health", (health) => hud.showHealth(health));
    const offPause = gameplay.gameEvents.on("pause:changed", (value) => { paused = value; syncPause(); });
    // UI 场景可能先于玩法场景更新，等本帧战斗结算后再绘制判定。
    this.game.events.on(Phaser.Core.Events.POST_STEP, this.updateDebug, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.POST_STEP, this.updateDebug, this);
      this.events.off(Phaser.Scenes.Events.UPDATE, refreshSkills);
      offHealth();
      offPause();
    });
  }

  private updateDebug(time: number): void {
    this.debug.update(
      time, this.game.loop.actualFps, this.gameplay.player.position,
      this.gameplay.physics.world.bounds, this.gameplay.collisionBodies, this.gameplay.combat, this.gameplay.targets[0], this.gameplay.meter,
      this.gameplay.training.rollMode, this.gameplay.lastHit,
    );
  }
}
