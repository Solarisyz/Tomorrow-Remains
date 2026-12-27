import { expect, it } from "vitest";
import { CombatController } from "../src/combat/CombatController";
import { combatConfig } from "../src/config/combat";
import { goods } from "../src/config/build";
import { ActionButtons, initialFacing } from "../src/core/inputState";
import { actionDisplay, offerLabel, slotDisplay } from "../src/ui/hudState";
import { RunState } from "../src/upgrades/RunState";

it("空槽、动作锁定和冷却分别显示，未到期的冷却不会显示 0 秒", () => {
  const c = new CombatController();
  expect(slotDisplay(c.skills.snapshot[1], true).text).toBe("—");
  const slot = c.run.slots[0] = { id: "wave", level: 1, total: 4, remaining: .01 };
  expect(slotDisplay(c.skills.snapshot[0], true)).toEqual({cooling:true,dim:true,text:"0.1s"});
  slot.remaining = 0;
  expect(slotDisplay(c.skills.snapshot[0], false).text).toBe("锁定");
  expect(slotDisplay(c.skills.snapshot[0], true)).toEqual({cooling:false,dim:false,text:""});
});

it("双闪有剩余次数时显示回充秒数并保留可用亮度", () => {
  const c = new CombatController();
  const slot = c.run.slots[0] = { id: "dash", level: 3, mutation:"a", charges:1, total:3.5, remaining:2 };
  expect(slotDisplay(c.skills.snapshot[0], true)).toEqual({cooling:false,dim:false,text:"2.0s"});
  slot.charges = 0;
  expect(slotDisplay(c.skills.snapshot[0], true)).toEqual({cooling:true,dim:true,text:"2.0s"});
});

it("闪避指示跟随动作进度，硬直时熄灭，生命不参与判定", () => {
  const c = new CombatController(), buttons = new ActionButtons(), move = {x:0,y:0};
  const tick = (dt: number) => c.update(dt,{move,aim:initialFacing,pointerWorld:null,buttons:buttons.sample()},move,[]);
  c.run.hp.takeDamage({amount:12});
  buttons.set("dodge",true);
  tick(0);
  buttons.set("dodge",false);
  tick(combatConfig.dodgeDuration / 2);
  expect(actionDisplay(c)).toEqual({ready:false,dodgeProgress:.5,canQueueSkill:true});
  tick(combatConfig.dodgeDuration / 2);
  expect(actionDisplay(c).ready).toBe(true);
  c.stagger(initialFacing);
  expect(actionDisplay(c)).toEqual({ready:false,dodgeProgress:0,canQueueSkill:false});
});

it("修复剂卡片随余额、生命、售罄状态变化", () => {
  const run = new RunState();
  run.choose(run.offerId,{id:run.choices[0]});
  run.openRestShop();
  expect(offerLabel(run,"small")).toBe("余额不足");
  run.gold = goods.small[1];
  expect(offerLabel(run,"small")).toBe("生命已满");
  run.hp.takeDamage({amount:10});
  expect(offerLabel(run,"small")).toBe("购买");
  expect(run.buy(run.offerId,"small")).toBe(true);
  expect(offerLabel(run,"small")).toBe("已售罄");
});
