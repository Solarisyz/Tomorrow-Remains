import type Phaser from "phaser";
import type { Point } from "../core/contracts";

export class DebugPanel {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private nextReadout = 0;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(8).setVisible(false);
    this.text = scene.add.text(1210, 130, "", {
      fontFamily: "Consolas, Microsoft YaHei, monospace",
      fontSize: "15px",
      color: "#b9f4e8",
      backgroundColor: "#101927",
      padding: { x: 10, y: 8 },
      align: "right",
    }).setOrigin(1, 0).setDepth(9).setVisible(false);
  }

  toggle(): void {
    const visible = !this.graphics.visible;
    this.graphics.setVisible(visible);
    this.text.setVisible(visible);
    this.nextReadout = 0;
  }

  update(
    time: number,
    fps: number,
    position: Point,
    bounds: Phaser.Geom.Rectangle,
    bodies: readonly (Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody)[],
  ): void {
    if (!this.graphics.visible) return;
    this.graphics.clear().lineStyle(1, 0x83e6cd, 0.95).strokeRectShape(bounds);
    for (const body of bodies) {
      this.graphics.strokeRect(body.x, body.y, body.width, body.height);
    }
    if (time >= this.nextReadout) {
      this.text.setText(`FPS ${fps.toFixed(1)}\nX ${position.x.toFixed(1)}  Y ${position.y.toFixed(1)}`);
      this.nextReadout = time + 150;
    }
  }
}
