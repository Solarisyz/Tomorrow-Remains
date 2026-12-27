import type Phaser from "phaser";
import { floatingSchool, type SchoolStage } from "../config/floatingSchool";
import { SchoolTerrain } from "./SchoolTerrain";

export function createFloatingSchoolMap(scene: Phaser.Scene, stage: SchoolStage) {
  const { texture, bounds, barriers, rift } = floatingSchool[stage];
  const { width, height } = scene.scale.gameSize;
  scene.add.image(0, 0, texture).setOrigin(0).setDisplaySize(width, height).setDepth(-10);
  const riftLayer = rift && scene.add.image(0, 0, rift.texture)
    .setOrigin(0).setDisplaySize(width, height).setDepth(-9).setAlpha(0);

  const [left, top, right, bottom] = bounds;
  scene.physics.world.setBounds(left, top, right - left, bottom - top);
  const walls = scene.physics.add.staticGroup();
  for (const [x1, y1, x2, y2] of barriers) {
    walls.add(scene.add.zone((x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1));
  }
  return { walls, terrain: new SchoolTerrain(bounds, barriers), riftLayer };
}
