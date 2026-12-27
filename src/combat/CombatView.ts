import { AudioManager } from "../core/AudioManager";
import { sounds } from "../core/assets";
import { CombatCues, cueVolumes } from "./CombatCues";
import type { Hit } from "./DamageResolver";
import { HitStop } from "./HitStop";
import type Phaser from "phaser";
import { CombatHud } from "../ui/CombatHud";
import { type Skill, skillIds } from "../config/build";
import type { CombatController } from "./CombatController";
import type { PlaceholderPlayer } from "../player/PlaceholderPlayer";
import { hitDirection } from "../player/HitReaction";
import type { InputSnapshot, Point } from "../core/contracts";
import type { WeaponMount } from "../weapons/WeaponMount";
import { CombatFeedback } from "./CombatFeedback";

export class CombatView {
  trainingPage = 0;
  private readonly audio: AudioManager;
  private readonly cues: CombatCues;
  readonly hitStop = new HitStop();
  readonly feedback: CombatFeedback;
  private readonly hud: CombatHud;
  constructor(
    scene: Phaser.Scene,
    public combat: CombatController,
    private training = false,
  ) {
    this.audio = new AudioManager(scene);
    this.cues = new CombatCues(cue => {
      this.audio.play(cue === "woodHit" ? sounds.woodHit : `combat-${cue}`, cueVolumes[cue]);
    });
    scene.events.once("shutdown", () => this.silence());
    this.hitStop.bind(scene);
    this.feedback = new CombatFeedback(scene);
    this.hud = new CombatHud(scene,training);
  }
  silence() {
    this.audio.destroy();
  }

  confirmHit(hit: Hit, position?: Point) {
    if (hit.kind === "enemy" || !position || hit.applied <= 0) return;
    this.cues.contact(hit, this.training);
    this.hitStop.request(hit);
    this.feedback.impacts.add(hit, position, this.combat.facing);
  }

  evadeContact(player: PlaceholderPlayer, source: Point) {
    const result = this.combat.evadeContact(player.position);
    if (result === "counter") this.cues.counter();
    if (result === "perfect") {
      this.hitStop.perfectDodge();
      this.cues.perfectDodge();
      this.hud.perfect();
      this.feedback.startPerfect(this.combat, player, source);
    }
    return result;
  }

  receiveHit(source: Point, player: PlaceholderPlayer, weapon: WeaponMount, hit: Hit) {
    this.cues.received(hit);
    this.hud.update(this.combat,this.trainingPage);
    const shieldOnly = hit.applied === 0;
    const aim = hitDirection(player.position, source, this.combat.facing);
    if (!shieldOnly) {
      if (!this.combat.stagger(aim)) return;
      player.knockBack(aim);
      this.feedback.cancelSwing();
    }
    this.feedback.playerImpact.start(aim, player, weapon, this.combat, shieldOnly, hit.absorbed > 0);
  }

  render(player: PlaceholderPlayer, weapon: WeaponMount, input: InputSnapshot, dt = 0) {
    const c = this.combat;
    this.cues.update(c, dt);
    const { attack, facing, run, skills: controller, dodgeDirection: dodge } = c;
    const motion = controller.movement;
    if (!c.stunned) player.move(input, dodge ?? facing, dodge, !!attack, run.stats.value.speed, motion);
    this.feedback.update(dt, c, player, weapon);
    this.hud.update(c,this.trainingPage);
  }
  trainingSkill(index: number, slot: number) {
    const id: Skill = skillIds[index];
    const run = this.combat.run;
    if (!this.training || !id || this.combat.state !== "idle") return;
    if (run.slots[1 - slot]?.id === id) {
      run.slots.reverse();
      return;
    }
    this.combat.skills.resetTraining();
    const current = run.slots[slot];
    if (current?.id !== id || current.mutation === "b") {
      run.slots[slot] = { id, level: 1, total: 0, remaining: 0 };
    } else if (current.level < 3) current.level = current.level === 1 ? 2 : 3;
    else current.mutation = current.mutation ? "b" : "a";
  }
}
