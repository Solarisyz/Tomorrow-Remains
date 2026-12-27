import { angleOffset, sector } from "./Facing";
import { skills } from "../config/build";
import type { PlayerCharacter } from "../core/assets";
import type { Point } from "../core/contracts";
import type { SkillController } from "../skills/SkillController";
import { swordGeometry } from "../weapons/SwordGeometry";
import { attackFrame, type AttackPose } from "./AttackPose";
import { shionActionLayout, shionAttackGrip } from "./ShionFrames";

const circle = 2 * Math.PI;
const unit = (t: number) => Math.max(0, Math.min(1, t));
const ease = (t: number) => t * t * (3 - 2 * t);
type Motion = { pose: AttackPose; blade: Point };

const waveExtension = 12;
export const waveHeight = 38;

// 从脚底支点到持剑手的平面投影。角色腰线比脚底高 46 px，出刃时抬身 2 px。
function waveProjection(aim: Point, character: PlayerCharacter) {
  const frame = attackFrame(sector(Math.atan2(aim.y, aim.x)), 1);
  const { size, displaySize, footX, footY } = shionActionLayout;
  const grip = character === "shion" ? shionAttackGrip(frame.vertical, frame.key) : frame.hand;
  const anchor = character === "shion"
    ? { x: footX, y: footY, scale: displaySize / size }
    : { x: frame.originX * frame.width, y: frame.originY * frame.height, scale: frame.scale };
  const dx = (grip.x - anchor.x) * anchor.scale * (frame.flip ? -1 : 1);
  const dy = (grip.y - anchor.y) * anchor.scale + waveHeight + 8 - 2;
  const reach = (swordGeometry.tip - swordGeometry.grip) * swordGeometry.width;
  // 沿垂直于出剑方向的轴调整重心，剑尖与伤害中心线在同一腰高平面。
  const lateral = dy * aim.x - dx * aim.y;
  return {
    distance: waveExtension + reach + dx * aim.x + dy * aim.y,
    shift: { x: lateral * aim.y, y: -lateral * aim.x },
  };
}

export function waveLaunchDistance(aim: Point, character: PlayerCharacter = "rin") {
  return waveProjection(aim, character).distance;
}

export function skillPose(
  cast: SkillController["cast"], facing: Point, boostAge: number, character: PlayerCharacter = "rin",
): Motion | undefined {
  if (cast?.id === "dash") {
    const [wind, active, tail] = skills.dash.timing;
    const reach = ease(unit((cast.time - wind) / 0.033));
    const settle = ease(unit((cast.time - wind - active) / tail));
    return {
      blade: cast.aim,
      pose: {
        direction: sector(Math.atan2(cast.aim.y, cast.aim.x)), dash: true,
        column: cast.time >= wind && settle < 0.75 ? 1 : 0,
        forward: -5 + 14 * reach - 9 * settle, lift: 3 * reach * (1 - settle),
      },
    };
  }
  if (cast?.id === "wave") {
    const [wind, active, tail] = skills.wave.timing;
    const t = cast.justFired ? wind : cast.time;
    const draw = ease(unit(t / (wind * 0.45)));
    const cut = ease(unit((t - wind * 0.45) / (wind * 0.55)));
    const follow = ease(unit((t - wind) / (active + tail * 0.24)));
    const settle = ease(unit((t - wind - active - tail * 0.24) / (tail * 0.76)));
    if (settle > 0.92) return;
    // 左右镜像横斩，转肩时身体略滞后于剑身，出刃一帧对准锁定方向。
    const base = Math.atan2(cast.aim.y, cast.aim.x);
    const side = [3, 4, 5].includes(sector(base)) ? -1 : 1;
    const offset = side * (-1.68 * (draw - cut) + 1.81 * (follow - settle));
    const angle = base + offset;
    const { shift } = waveProjection(cast.aim, character);
    const weight = cut - follow;
    return {
      blade: t === wind ? cast.aim : { x: Math.cos(angle), y: Math.sin(angle) },
      pose: {
        direction: sector(base + offset * 0.9),
        column: cut < 0.32 || settle > 0.48 ? 0 : 1,
        forward: -7 * (draw - cut) + waveExtension * (cut - settle),
        lift: 2 * weight,
        shift: { x: shift.x * weight, y: shift.y * weight },
      },
    };
  }
  if (cast?.id === "spin") {
    const [wind, active, tail] = skills.spin.timing;
    const draw = ease(unit(cast.time / wind));
    const swing = unit((cast.time - wind) / active);
    const settle = ease(unit((cast.time - wind - active) / tail));
    // 反向拧腰蓄力，生效段匀速扫满一周，余势回到起手方向。
    const angle = Math.atan2(cast.aim.y, cast.aim.x) + circle * (swing * (cast.mutation === "a" ? 2 : 1) - (draw - settle) / 8);
    const blade = { x: Math.cos(angle), y: Math.sin(angle) };
    if (settle > 0.95) return;
    return {
      blade,
      pose: {
        direction: sector(angle),
        column: cast.time < wind * 0.72 || settle > 0.57 ? 0 : 1,
        forward: 5 * (draw - settle), lift: 5 * Math.sin(Math.PI * swing) - 3 * (draw - settle),
      },
    };
  }
  if (cast && cast.id !== "boost") {
    const { aim, id, time } = cast;
    const [wind, active, tail] = skills[id].timing;
    const angle = Math.atan2(aim.y, aim.x);
    const side = aim.x < 0 ? -1 : 1;
    const lift = ease(unit(time / (wind || 0.08)));
    const settle = ease(unit((time - wind - active) / tail));
    const hit = ease(unit((time - wind) / active));
    const parry = id === "counter";
    const strike = parry ? (cast.fired ? settle : 0) : hit;
    const guard = lift * (1 - strike) * (1 - settle);
    const rotation = angle - side * (parry ? 1.2 : 1.55) * guard;
    return {
      blade: { x: Math.cos(rotation), y: Math.sin(rotation) },
      pose: {
        direction: sector(angle), column: guard > 0.5 ? 4 : strike > 0.45 ? 1 : 0,
        forward: -5 * guard + 10 * strike * (1 - settle),
        lift: (id === "thunder" ? 10 : 3) * guard - 4 * strike * (1 - settle),
      },
    };
  }
  if (!cast && boostAge < 0.42) {
    const rise = ease(unit((boostAge - 0.07) / 0.14));
    const settle = ease(unit((boostAge - 0.25) / 0.17));
    const lift = rise - settle;
    const angle = Math.atan2(facing.y, facing.x);
    const side = [3, 4, 5].includes(sector(angle)) ? -1 : 1;
    // 收剑、举剑引爆、落回持剑姿势。瞬发增益不占战斗动作锁。
    const rotation = Math.atan2(0.4 - 1.4 * lift, side * (0.9 - 0.64 * lift)) + angleOffset(angle);
    const blade = { x: Math.cos(rotation), y: Math.sin(rotation) };
    return {
      blade,
      pose: {
        direction: sector(angle), column: lift < 0.2 ? 0 : lift < 0.75 ? 3 : 4,
        forward: 0, lift: -3 + 9 * lift + 3 * settle,
      },
    };
  }
}
