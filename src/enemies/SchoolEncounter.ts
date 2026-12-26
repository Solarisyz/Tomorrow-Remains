import type Phaser from "phaser";
import type { SchoolWave } from "../config/floatingSchool";
import { gardenCombat, gardenMonsterAction, type GardenMonsterKind } from "../config/skyGarden";
import type { Point } from "../core/contracts";
import type { GardenBattlefield } from "../levels/GardenBattlefield";
import { GardenAttackCadence } from "./GardenAttackCadence";
import { GardenAwareness } from "./GardenAwareness";
import { GardenMonster } from "./GardenMonster";
import { GardenSporeVolleys, type GardenHit } from "./GardenSporeVolleys";

export class SchoolEncounter {
  private phase: "warning" | "fight" | "clearing" = "warning";
  private wave = 0;
  private deadline = 0;
  private time = 0;
  private monsters: GardenMonster[] = [];
  private cadence = new GardenAttackCadence();
  private awareness = new GardenAwareness();
  private readonly group: Phaser.Physics.Arcade.Group;
  private readonly warning: Phaser.GameObjects.Graphics;
  private readonly spores: GardenSporeVolleys;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly waves: readonly SchoolWave[],
    walls: Phaser.Physics.Arcade.StaticGroup,
    private readonly map: GardenBattlefield,
    private readonly showStatus: (status: string) => void,
    private readonly onHit: (at: Point, damage: number) => void,
    private readonly playerPosition: () => Point,
  ) {
    this.group = scene.physics.add.group();
    scene.physics.add.collider(this.group, walls);
    this.warning = scene.add.graphics().setDepth(-3);
    this.spores = new GardenSporeVolleys(scene);
    this.startWarning(gardenCombat.firstWarningMs);
  }

  targets(origin: Point): readonly GardenMonster[] {
    return this.monsters.filter(monster => !monster.defeated && this.map.lineClear(origin, monster.position));
  }

  update(time: number, hurt: GardenHit): boolean {
    this.time = time;
    if (this.phase === "warning") {
      if (time >= this.deadline) this.spawn();
      else this.drawWarning();
      return false;
    }
    if (this.phase === "clearing") return time >= this.deadline;
    if (this.monsters.some(monster => monster.defeated)) {
      this.monsters = this.monsters.filter(monster => !monster.defeated);
      this.showCount();
    }
    if (!this.monsters.length) {
      this.spores.clear();
      if (this.wave + 1 < this.waves.length) {
        this.wave++;
        this.startWarning(gardenCombat.spawnWarningMs);
      } else {
        this.phase = "clearing";
        this.deadline = time + gardenMonsterAction.deathMs;
        this.showStatus("区域已清空");
      }
      return false;
    }
    const player = this.playerPosition();
    this.awareness.update(time, player, this.monsters, (from, to) => this.map.lineClear(from, to));
    for (const monster of [...this.monsters].sort((a, b) => a.lastWindup - b.lastWindup)) {
      monster.update(time, this.awareness.isAlert(monster.group), player, this.map, this.monsters,
        this.requestWindup, this.spores, hurt);
    }
    this.spores.update(time, player, this.map, hurt);
    return false;
  }

  stop(): void {
    this.warning.clear();
    this.spores.clear();
  }

  private readonly clock = () => this.time;
  private readonly requestWindup = (kind: GardenMonsterKind, group: number) => this.cadence.request(kind, group, this.time);

  private startWarning(duration: number): void {
    this.phase = "warning";
    this.deadline = this.time + duration;
    this.showStatus(`波次 ${this.wave + 1} / ${this.waves.length}   ·   异种即将出现`);
  }

  private drawWarning(): void {
    const alpha = 0.58 + 0.18 * Math.sin(this.time / 115);
    this.warning.clear();
    for (const [, x, y] of this.waves[this.wave].flat()) {
      this.warning.fillStyle(0x874daf, 0.18).fillCircle(x, y, 22);
      this.warning.lineStyle(3, 0x7c469e, alpha).strokeCircle(x, y, 23);
      this.warning.lineStyle(2, 0xb565bf, alpha).strokeCircle(x, y, 30);
    }
  }

  private spawn(): void {
    this.warning.clear();
    this.cadence = new GardenAttackCadence();
    this.awareness = new GardenAwareness();
    this.monsters = this.waves[this.wave].flatMap((spawns, group) => spawns.map(([kind, x, y], index) => {
      const monster = new GardenMonster(this.scene, `${this.wave}-${group}-${index}`, kind, { x, y },
        index, this.clock, group, this.onHit, this.playerPosition);
      this.group.add(monster.collider);
      return monster;
    }));
    this.phase = "fight";
    this.showCount();
  }

  private showCount(): void {
    this.showStatus(`波次 ${this.wave + 1} / ${this.waves.length}   ·   异种 ${this.monsters.length}`);
  }
}
