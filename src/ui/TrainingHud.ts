import Phaser from "phaser";
import type { HealthState } from "../core/contracts";
import { trainingCharacters, type PlayerCharacter } from "../core/assets";
import { skills } from "../config/build";
import type { Equipped } from "../upgrades/RunState";
import { restartKey } from "../core/keyBindings";

const font = "Segoe UI, Microsoft YaHei, sans-serif";

export class TrainingHud {
  private readonly healthFill: Phaser.GameObjects.Rectangle;
  private readonly healthText: Phaser.GameObjects.Text;
  private readonly characterName: Phaser.GameObjects.Text;
  private readonly portrait: Phaser.GameObjects.Image;
  private readonly combo: Phaser.GameObjects.Text;
  private readonly pauseOverlay: Phaser.GameObjects.Container;

  private readonly skillRows: ((slot: Equipped | undefined, ready: boolean) => void)[] = [];

  constructor(private readonly scene: Phaser.Scene, adjust: (index: number, action: "level" | "a" | "b") => void) {
    const title = this.label(56, 6, "Tomorrow Remains", 24, "#f2eee6").setFontStyle("bold");
    this.label(title.x + title.width + 16, 12, "训练场", 15, "#9fadc2");
    this.label(1224, 12, `WASD / 方向键 移动转向    ·    左键 朝鼠标攻击    ·    H 防御练习    ·    Esc 暂停    ·    ${restartKey} 重开    ·    F3 调试`,
      15, "#e7edf5").setOrigin(1, 0);

    scene.add.rectangle(77, 65, 42, 48, 0x1b2638).setStrokeStyle(1, 0x54667e);
    this.portrait = scene.add.image(77, 65, trainingCharacters.rin.portrait);
    this.characterName = this.label(112, 52, "", 20, "#f2eee6").setFontStyle("bold");

    const hint = "R 重置本轮    ·    1–4 选 Q    ·    5–8 选 E    ·    9 翻页    ·    0 清除冷却和效果    ·    点击突变直接满级，再点取消";
    const help = this.label(640, 698, hint, 14, "#a4dbea").setOrigin(0.5);
    for (const [index, key] of ["Q", "E"].entries()) {
      const left = 240 + index * 338;
      const title = this.label(left, 34, "", 15, "#b5f6ff").setFontStyle("bold");
      let current: Equipped | undefined;
      let enabled = false;
      let hovered: "a" | "b" | undefined;
      const controls = (["level", "a", "b"] as const).map((action, i) => {
        const width = i ? 116 : 72;
        const x = left + (i ? 138 + (i - 1) * 124 : 36);
        const rect = scene.add.rectangle(x, 80, width, 32, 0x183956).setInteractive({ useHandCursor: true });
        const text = this.label(x, 80, "", 14, "#ffffff").setOrigin(0.5);
        let armed = false;
        rect.on("pointerover", () => {
          rect.setAlpha(0.8);
          hovered = action === "level" ? undefined : action;
          if (current && hovered) help.setText(skills[current.id][hovered].join("    ·    "));
        }).on("pointerout", () => {
          armed = false;
          hovered = undefined;
          rect.setAlpha(1);
          help.setText(hint);
        }).on("pointerdown", (p: Phaser.Input.Pointer) => {
          armed = enabled && p.button === 0;
        }).on("pointerup", (p: Phaser.Input.Pointer) => {
          if (armed && enabled && p.button === 0) adjust(index, action);
          armed = false;
        });
        return { action, rect, text };
      });
      let previous = "";
      this.skillRows.push((slot, ready) => {
        current = slot;
        enabled = !!slot && ready;
        const state = [slot?.id, slot?.level, slot?.mutation, enabled].join("/");
        if (state === previous) return;
        previous = state;
        if (hovered && slot) help.setText(skills[slot.id][hovered].join("    ·    "));
        title.setText(key + "   " + (slot ? skills[slot.id].name + "   Lv." + slot.level : "空槽"));
        for (const { action, rect, text } of controls) {
          const selected = action === slot?.mutation;
          const level = action === "level";
          const fill = selected ? 0x7448a5 : level ? 0x164b61 : 0x302b50;
          const line = selected ? 0xf2ccff : level ? 0x4da7b7 : 0x766399;
          rect.setFillStyle(fill).setStrokeStyle(selected ? 2 : 1, line);
          text.setAlpha(enabled ? 1 : 0.45).setText(level ? (slot?.level === 3 ? "重置" : "升级")
            : "突变 " + action.toUpperCase() + (slot ? " · " + skills[slot.id][action][0] : ""));
        }
      });
    }
    const graphics = scene.add.graphics();
    graphics.lineStyle(1, 0x37465d).strokeLineShape(new Phaser.Geom.Line(56, 633, 1224, 633));
    graphics.fillStyle(0x1b2638).fillRoundedRect(56, 660, 244, 10, 4);
    this.healthFill = scene.add.rectangle(57, 665, 242, 6, 0x7dd8bf).setOrigin(0, 0.5);
    this.label(56, 638, "生命", 14, "#a8b6c9");
    this.healthText = this.label(300, 637, "", 14, "#def7ee").setOrigin(1, 0);

    const slots = [
      ["左键 / J", "三段斩"], ["空格 / Shift", "闪避"],
    ];
    this.combo = this.label(390, 637, "长剑   /   突刺  →  上挑斩  →  下劈", 15, "#9fbed6");
    this.label(390, 663, "闪避中按攻击可接闪袭", 14, "#a8b6c9");
    slots.forEach(([key, label], index) => {
      const left = 750 + index * 162;
      graphics.fillStyle(0x162638).fillRoundedRect(left, 642, 150, 40, 6);
      graphics.lineStyle(1, 0x364d64).strokeRoundedRect(left, 642, 150, 40, 6);
      this.label(left + 12, 652, key, 15, "#f2cd96");
      this.label(left + 138, 652, label, 15, "#bcd6e8").setOrigin(1, 0);
    });

    const shade = scene.add.rectangle(640, 360, 1280, 720, 0x070c16, 0.74);
    const panel = scene.add.rectangle(640, 360, 344, 134, 0x192538).setStrokeStyle(1, 0x647893);
    const pauseTitle = this.label(640, 334, "训练暂停", 29, "#f4e8d6").setOrigin(0.5);
    const controls = this.label(640, 381, `Esc 继续    ·    ${restartKey} 重开`, 16, "#bac8dc").setOrigin(0.5);
    this.pauseOverlay = scene.add.container(0, 0, [shade, panel, pauseTitle, controls]).setDepth(20).setVisible(false);
  }

  showCombo(rush: boolean) {
    this.combo.setText(rush ? "破阵   /   闪袭  →  下劈" : "长剑   /   突刺  →  上挑斩  →  下劈");
  }

  showSkills(slots: readonly (Equipped | undefined)[], ready: boolean) {
    this.skillRows.forEach((update, index) => update(slots[index], ready));
  }

  showHealth({ current, max }: HealthState): void {
    this.healthText.setText(`${current} / ${max}`);
    this.healthFill.setScale(max > 0 ? Phaser.Math.Clamp(current / max, 0, 1) : 0, 1);
  }

  showCharacter(character: PlayerCharacter): void {
    const { name, portrait } = trainingCharacters[character];
    this.portrait.setTexture(portrait);
    this.portrait.setScale(44 / this.portrait.height);
    this.characterName.setText(name);
  }

  showPaused(paused: boolean): void {
    this.pauseOverlay.setVisible(paused);
  }

  private label(x: number, y: number, text: string, fontSize: number, color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, text, { fontFamily: font, fontSize, color });
  }
}
