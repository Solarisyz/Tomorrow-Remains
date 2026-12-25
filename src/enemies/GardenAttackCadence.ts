import { gardenGroupAttack, gardenLunges, gardenMonsters, gardenSpores, type GardenMonsterKind } from "../config/skyGarden";

export class GardenAttackCadence {
  private readonly groups = new Map<number, { windupAfter: number; releaseAfter: number }>();
  private readonly nextKind: Record<GardenMonsterKind, number> = { d: 0, s: 0, b: 0 };

  request(kind: GardenMonsterKind, group: number, time: number): boolean {
    const release = time + gardenMonsters[kind].windupMs;
    const previous = this.groups.get(group);
    if (time < this.nextKind[kind]
      || (previous && (time < previous.windupAfter || release < previous.releaseAfter))) return false;

    const gap = kind === "b" ? gardenSpores.windupGapMs : gardenLunges[kind].windupGapMs;
    this.nextKind[kind] = time + gap;
    this.groups.set(group, {
      windupAfter: time + gardenGroupAttack.windupGapMs,
      releaseAfter: release + gardenGroupAttack.releaseGapMs,
    });
    return true;
  }
}
