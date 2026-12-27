import type Phaser from "phaser";
import { restartKey } from "../core/keyBindings";
import { route, ticket, type, type TicketOption } from "./Skyline";

export class AcademyHud {
  private readonly wave;
  private readonly info;
  private overlay?: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly actions: { stats: () => void; resume: () => void; retry: () => void; menu: () => void },
  ) {
    this.wave = route(scene,"日曜广场","科技学园");
    this.info = type(scene,640,674,"",15).setBackgroundColor("#082574").setPadding(12,6,12,6).setDepth(20);
  }

  showWave(index: number, total: number, status: string, hint: string) {
    this.wave(`波次 ${index} / ${total}    ·    ${status}`);
    this.info.setText(hint).setScale(Math.min(1,555/this.info.width));
  }

  hideOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
  }

  showOverlay(kind: "pause" | "defeat") {
    this.hideOverlay();
    const { scene, actions } = this;
    const paused = kind === "pause";
    const options: TicketOption[] = paused ? [["继续挑战",actions.resume],["角色属性",actions.stats]] : [];
    this.overlay = ticket(scene,paused ? "行动暂停" : "挑战失败",paused ? "Esc 继续挑战" : "按 "+restartKey+" 重新挑战",
      [...options,["重新挑战",actions.retry],["返回菜单",actions.menu]]);
  }
}
