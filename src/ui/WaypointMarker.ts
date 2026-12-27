import type Phaser from "phaser";
import type { Point } from "../core/contracts";
import { blue, navy, orange, plate, stripes, white } from "./Skyline";

type Kind = "travel" | "rest" | "comms";

const colors = {
  travel: [blue, orange],
  rest: [0x08745b, 0x78efd0],
  comms: [0x4945a8, 0xcab4ff],
} as const;

export function createWaypointMarker(scene: Phaser.Scene, at: Point, kind: Kind) {
  const [fill, accent] = colors[kind];
  const g = scene.add.graphics();
  plate(g, 0, 3, 53, 21, navy);
  plate(g, 0, 0, 53, 21, fill, white);
  stripes(g, 17, -5, 10, accent, 2);
  g.fillStyle(white);
  if (kind === "rest") {
    g.fillRect(-12, -2, 14, 4).fillRect(-7, -7, 4, 14);
  } else if (kind === "comms") {
    g.fillRect(-12, 2, 3, 5).fillRect(-7, -2, 3, 9).fillRect(-2, -6, 3, 13);
  } else {
    g.fillPoints([
      { x: -13, y: -6 }, { x: -3, y: -6 }, { x: 4, y: 0 },
      { x: -3, y: 6 }, { x: -13, y: 6 }, { x: -6, y: 0 },
    ], true);
  }
  return g.setPosition(at.x, at.y).setDepth(-1);
}
