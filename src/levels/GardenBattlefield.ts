import type { Point } from "../core/contracts";
import type { GardenNavigation } from "./GardenNavigation";
import type { GardenAttackPath } from "./gardenAttackPath";

export type GardenMovement = Pick<GardenNavigation, "canTravel" | "chase" | "route">;

export interface GardenBattlefield {
  readonly navigation: GardenMovement;
  lineClear(from: Point, to: Point): boolean;
  attackPath(origin: Point, direction: Point, reach: number, clearance: number): GardenAttackPath;
}
