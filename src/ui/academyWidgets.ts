import type Phaser from "phaser";

export const palette = {
  ink: 0x11243b, blue: 0x164267, line: 0x5d8caa, light: 0xf5fbff, sky: 0x85e3ef,
  text: "#f4fbff", muted: "#b8d3e4", aqua: "#91edf4", gold: "#ffe2a0",
};

export function label(
  scene: Phaser.Scene, x: number, y: number, value: string,
  size: number, color = palette.text, bold = false,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, value, {
    color, fontSize: size, fontFamily: "Segoe UI, Microsoft YaHei, sans-serif",
    fontStyle: bold ? "bold" : "normal",
  });
}

export function button(
  scene: Phaser.Scene, x: number, y: number, width: number, text: string, onClick: () => void,
  primary = false,
): Phaser.GameObjects.Container {
  const fill = primary ? palette.sky : palette.blue;
  const plate = scene.add.rectangle(0, 0, width, 42, fill).setStrokeStyle(1, palette.line);
  const caption = label(scene, 0, 0, text, 16, primary ? "#0d304a" : palette.text, true).setOrigin(0.5);
  plate.setInteractive({ useHandCursor: true })
    .on("pointerover", () => plate.setFillStyle(primary ? 0xb9f8fd : 0x21577d))
    .on("pointerout", () => plate.setFillStyle(fill))
    .on("pointerup", onClick);
  return scene.add.container(x, y, [plate, caption]);
}
