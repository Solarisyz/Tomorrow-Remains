import Phaser from "phaser";
import type { HealthState } from "../core/contracts";
import { trainingCharacters, type PlayerCharacter } from "../core/assets";
import { skills } from "../config/build";
import type { Equipped } from "../upgrades/RunState";
import { textures } from "../core/assets";
import { ticket } from "./Skyline";
import { restartKey } from "../core/keyBindings";

const font = "Segoe UI, Microsoft YaHei, sans-serif";

export class TrainingHud {
  private readonly healthFill: Phaser.GameObjects.Rectangle;
  private readonly healthText: Phaser.GameObjects.Text;
  private readonly characterName: Phaser.GameObjects.Text;
  private readonly portrait: Phaser.GameObjects.Image;
  private pauseOverlay?: Phaser.GameObjects.Container;

  private readonly skillRows: ((slot: Equipped | undefined, ready: boolean) => void)[] = [];

  constructor(private readonly scene: Phaser.Scene, adjust: (index: number, action: "level" | "a" | "b") => void,
    private resume: () => void, private restart: () => void, private leave: () => void, private trial: boolean) {
    const title = this.label(56, 6, "Tomorrow Remains", 24, "#f2eee6").setFontStyle("bold");
    this.label(title.x + title.width + 16, 12, "训练场", 15, "#9fadc2");
    this.label(1224, 12, `WASD / 方向键 移动转向    ·    左键 朝鼠标攻击    ·    H 防御练习    ·    Esc 暂停    ·    ${restartKey} 重开    ·    F3 调试`,
      15, "#e7edf5").setOrigin(1, 0);

    scene.add.rectangle(77, 65, 56, 48, 0x0645c7).setStrokeStyle(1, 0xc5e7ff);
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
          const fill = selected ? 0xb65005 : level ? 0x0645c7 : 0x092e87;
          const line = selected ? 0xffd582 : level ? 0x63beff : 0x80aaff;
          rect.setFillStyle(fill).setStrokeStyle(selected ? 2 : 1, line);
          text.setAlpha(enabled ? 1 : 0.45).setText(level ? (slot?.level === 3 ? "重置" : "升级")
            : "突变 " + action.toUpperCase() + (slot ? " · " + skills[slot.id][action][0] : ""));
        }
      });
    }
    scene.add.rectangle(480,657,236,12,0x1244af);
    this.healthFill = scene.add.rectangle(362,657,236,10,0xff8900).setOrigin(0,.5);
    this.healthText = this.label(480,675,"",14,"#ffffff").setOrigin(.5);
    this.label(615,649,"左键 / J   三段斩",14,"#deeaff");
    this.label(615,670,"Space / Shift   闪避",14,"#deeaff");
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
    if (character === "rin") this.portrait.setTexture(textures.skyline,"rin");
    else this.portrait.setTexture(portrait);
    this.portrait.setScale(44 / this.portrait.height);
    this.characterName.setText(name);
  }

  showPaused(paused: boolean): void {
    this.pauseOverlay?.destroy();
    this.pauseOverlay = paused ? ticket(this.scene,"训练暂停","Esc 继续    /    T 重开    /    M 返回",
      [["继续训练",this.resume],["重新训练",this.restart],[this.trial ? "返回商店" : "返回菜单",this.leave]]) : undefined;
  }

  private label(x: number, y: number, text: string, fontSize: number, color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, text, { fontFamily: font, fontSize, color });
  }
}
