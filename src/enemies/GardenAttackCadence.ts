import { gardenGroupAttack, gardenLunges, gardenMonsters, gardenSpores, prismGuard, type GardenMonsterKind } from "../config/skyGarden";

const windupGap: Record<GardenMonsterKind, number> = {
  d: gardenLunges.d.windupGapMs,
  s: gardenLunges.s.windupGapMs,
  b: gardenSpores.windupGapMs,
  p: prismGuard.windupGapMs,
};

export class GardenAttackCadence {
  private readonly groups = new Map<number, { windupAfter: number; releaseAfter: number }>();
  private readonly nextKind: Record<GardenMonsterKind, number> = { d: 0, s: 0, b: 0, p: 0 };

  request(kind: GardenMonsterKind, group: number, time: number): boolean {
    const release = time + gardenMonsters[kind].windupMs;
    const previous = this.groups.get(group);
    if (time < this.nextKind[kind]
      || (previous && (time < previous.windupAfter || release < previous.releaseAfter))) return false;

    this.nextKind[kind] = time + windupGap[kind];
    this.groups.set(group, {
      windupAfter: time + gardenGroupAttack.windupGapMs,
      releaseAfter: release + gardenGroupAttack.releaseGapMs,
    });
    return true;
  }
}
