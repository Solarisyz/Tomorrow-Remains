import Phaser from "phaser";
import config from "../config/game.json";
import { textures } from "../core/assets";

const { bounds, obstacles } = config.room;
const { x, y, width, height } = bounds;
const centerX = x + width / 2;
const centerY = y + height / 2;

function diamond(graphics: Phaser.GameObjects.Graphics, px: number, py: number, radius: number): void {
  graphics.strokePoints([
    { x: px, y: py - radius },
    { x: px + radius, y: py },
    { x: px, y: py + radius },
    { x: px - radius, y: py },
  ], true);
}

function drawFloor(graphics: Phaser.GameObjects.Graphics): void {
  graphics.fillStyle(0x0e1724).fillRoundedRect(x - 12, y - 12, width + 24, height + 26, 12);
  graphics.fillStyle(0x172335).fillRect(x, y, width, height);

  const tile = 48;
  for (let row = 0; row * tile < height; row++) {
    for (let column = 0; column * tile < width; column++) {
      const tone = (row * 13 + column * 17) % 7;
      graphics.fillStyle(0x25344a, 0.05 + tone * 0.026);
      graphics.fillRect(
        x + column * tile + 1,
        y + row * tile + 1,
        Math.min(tile, width - column * tile) - 1,
        Math.min(tile, height - row * tile) - 1,
      );
    }
  }

  graphics.lineStyle(2, 0x54667e).strokeRect(x, y, width, height);
  graphics.lineStyle(1, 0x647893, 0.42).strokeRect(x + 15, y + 15, width - 30, height - 30);
  graphics.lineStyle(1, 0x687fa0, 0.2).strokeLineShape(
    new Phaser.Geom.Line(centerX, y + 16, centerX, y + height - 16),
  );
  graphics.strokeLineShape(new Phaser.Geom.Line(x + 16, centerY, x + width - 16, centerY));

  graphics.fillStyle(0x5c6c91, 0.08).fillCircle(centerX, centerY, 177);
  graphics.lineStyle(1, 0x8195bd, 0.32).strokeCircle(centerX, centerY, 177);
  graphics.lineStyle(1, 0x7692b8, 0.2).strokeCircle(centerX, centerY, 163);
  graphics.lineStyle(1, 0x859dc0, 0.26).strokeCircle(centerX, centerY, 68);
  diamond(graphics, centerX, centerY, 122);
  diamond(graphics, centerX, centerY, 37);
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = centerX + dx * (width / 2 - 29);
    const py = centerY + dy * (height / 2 - 29);
    graphics.lineStyle(1, 0xb9976c, 0.6);
    diamond(graphics, px, py, 6);
    graphics.fillStyle(0xebbc7f, 0.86).fillCircle(px, py, 2);
  }
}

export class TrainingRoom {
  readonly solids: Phaser.GameObjects.Zone[];

  constructor(scene: Phaser.Scene) {
    scene.physics.world.setBounds(x, y, width, height);
    if (!scene.textures.exists(textures.room)) this.bakeRoom(scene);
    scene.add.image(0, 0, textures.room).setOrigin(0).setDepth(-10);
    this.solids = obstacles.map(({ x: px, y: py, width: w, height: h }) => {
      const collider = scene.add.zone(px, py, w, h);
      scene.physics.add.existing(collider, true);
      return collider;
    });
  }

  private bakeRoom(scene: Phaser.Scene): void {
    const room = scene.add.graphics();
    drawFloor(room);
    for (const { x: px, y: py } of config.dummy.positions) {
      room.lineStyle(1, 0xd8a976, 0.32).strokeCircle(px, py, 36);
      room.lineStyle(1, 0xd8a976, 0.17).strokeCircle(px, py, 43);
    }
    for (const { x: px, y: py, width: w, height: h } of obstacles) {
      const left = px - w / 2;
      const top = py - h / 2;
      room.fillStyle(0x090e18, 0.68).fillRoundedRect(left + 6, top + 10, w, h, 7);
      room.fillStyle(0x263549).fillRoundedRect(left, top, w, h, 6);
      room.fillStyle(0x34455e).fillRoundedRect(left + 3, top + 2, w - 6, h - 13, 4);
      room.lineStyle(1, 0x586d89, 0.75).strokeRoundedRect(left + 5, top + 4, w - 10, h - 17, 4);
      room.lineStyle(1, 0x82a6b6, 0.42);
      diamond(room, px, py - 5, 13);
    }
    room.generateTexture(textures.room, config.viewport.width, config.viewport.height);
    room.destroy();
  }
}
