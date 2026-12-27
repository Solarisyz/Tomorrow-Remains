import type Phaser from "phaser";
import { speakers, type StoryLine } from "../story/chapterOne";
import { blue, ink, navy, orange, plate, route, stripes, ticket, type, white, type TicketOption } from "./Skyline";

export class ExpeditionHud {
  readonly setStatus: (text: string) => void;
  private readonly prompt;
  private readonly caption;
  private readonly captionFrame;
  private readonly captionName;
  private readonly captionBody;
  private modal?: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene, mapName: string, section: string) {
    this.setStatus = route(scene,mapName,section);
    this.captionFrame = scene.add.graphics();
    this.captionName = type(scene, 0, 0, "", 15);
    this.captionBody = type(scene, 0, 0, "", 16, ink).setOrigin(0, 0.5);
    this.caption = scene.add.container(640, 637, [this.captionFrame, this.captionName, this.captionBody])
      .setDepth(20).setScrollFactor(0).setVisible(false);
    this.prompt = type(scene,640,679,"",16).setBackgroundColor("#0845c5")
      .setPadding(14,6,14,6).setVisible(false).setDepth(20).setScrollFactor(0);
  }

  private message(label: Phaser.GameObjects.Text, value: string) {
    if (label.text === value) return;
    label.setText(value).setVisible(!!value).setScale(Math.min(1,555/label.width));
  }

  setPrompt(text: string) { this.message(this.prompt,text); }

  setCaption(line?: StoryLine) {
    if (!line) {
      this.caption.setVisible(false);
      return;
    }
    const text = {
      comms: "「" + line.text + "」", dialogue: "「" + line.text + "」",
      thought: "（" + line.text + "）", narration: line.text,
    }[line.kind];
    const name = line.kind === "comms" || line.kind === "dialogue" ? speakers[line.speaker] : "";
    const nameWidth = name ? 108 : 0;
    this.captionBody.setText(text).setScale(Math.min(1, (514 - nameWidth) / this.captionBody.width));
    const width = this.captionBody.displayWidth + nameWidth + 32;
    const left = -width / 2;
    this.captionBody.setX(left + nameWidth + 14);
    const frame = this.captionFrame.clear();
    plate(frame, 0, 3, width, 32, navy);
    plate(frame, 0, 0, width, 32, white, blue);
    this.captionName.setVisible(!!name);
    if (name) {
      plate(frame, left + nameWidth / 2, 0, nameWidth, 32, line.kind === "comms" ? navy : blue);
      this.captionName.setText(name).setX(left + nameWidth / 2 - 6);
      if (line.kind === "comms") stripes(frame, left + nameWidth - 14, -7, 14, orange, 2);
    }
    this.caption.setVisible(true);
  }

  showPause(resume: () => void, restart: () => void, menu: () => void, stats?: () => void) {
    const restartLabel = stats ? "重新出勤" : "从入口重开";
    const options: TicketOption[] = [["继续调查",resume]];
    if (stats) options.push(["角色属性",stats]);
    this.dialog("调查暂停","Esc 继续     /     T "+restartLabel+"     /     M 返回主菜单",
      [...options,[restartLabel,restart],["返回主菜单",menu]]);
  }

  showGardenResult(success: boolean, restart: () => void, menu: () => void, next: () => void) {
    if (!success) return this.showResult("返航锚已启动","生命体征濒危，凛已撤离界隙。可重新从庭院入口出勤。",restart,menu);
    this.dialog("空中庭院调查完成","观测数据已上传。前方通往错位的教学楼。",
      [["前往教学楼",next],["重新出勤",restart],["返回主菜单",menu]]);
  }

  showResult(title: string, description: string, restart: () => void, menu: () => void) {
    this.dialog(title,description,[["重新出勤",restart],["返回主菜单",menu]]);
  }

  closeModal() {
    this.modal?.destroy();
    this.modal = undefined;
  }

  private dialog(title: string, description: string, options: TicketOption[]) {
    this.closeModal();
    this.modal = ticket(this.scene,title,description,options);
  }
}
