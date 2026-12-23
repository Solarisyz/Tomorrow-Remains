import type Phaser from "phaser";
import config from "../config/game.json";
import { textures } from "../core/assets";
import type { Damageable, DamageRequest, DamageResult, HealthState, Point } from "../core/contracts";
import type { GameEvents } from "../core/GameEvents";
import { Health } from "../core/Health";

export class TrainingDummy implements Damageable {
  readonly collider: Phaser.GameObjects.Zone;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly healthPool = new Health(config.dummy.maxHealth);

  constructor(scene: Phaser.Scene, private readonly events: GameEvents, readonly id: string, { x, y }: Point) {
    const { width, height } = config.dummy.body;
    this.collider = scene.add.zone(x, y, width, height);
    scene.physics.add.existing(this.collider, true);
    scene.add.ellipse(x, y + 11, 49, 15, 0x090c15, 0.64);
    this.sprite = scene.add.image(x, y - 10, textures.dummy).setDepth(1);
    scene.add.rectangle(x, y - 49, 48, 5, 0x080e19).setDepth(2);
    this.fill = scene.add.rectangle(x - 23, y - 49, 46, 3, 0xe3ab74).setOrigin(0, 0.5).setDepth(3);
  }

  get health(): HealthState {
    return this.healthPool.state;
  }

  takeDamage(request: DamageRequest): DamageResult {
    const result = this.healthPool.takeDamage(request);
    if (result.applied > 0) {
      this.fill.setScale(result.health.current / result.health.max, 1);
      if (result.defeated) this.sprite.setTint(0x7b8391);
      this.events.emit("target:damaged", { targetId: this.id, request, result });
    }
    return result;
  }
}
