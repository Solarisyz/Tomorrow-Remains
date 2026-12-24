# 架构与共享接口

## 模块职责

| 路径 | 已实现的职责 |
|---|---|
| `src/main.ts` | 初始化 Phaser、固定逻辑画布、窗口适配和 Arcade Physics |
| `src/scenes/` | `BootScene` 加载资源，`GameScene` 组装玩法对象，`UIScene` 管理界面和训练场快捷键 |
| `src/core/` | 输入快照、共享类型、生命值、局内事件、资源键和音频播放 |
| `src/config/game.json` | 地图边界、出生点、速度、碰撞尺寸、生命值、挂点距离和音量 |
| `src/levels/` | 程序化训练场、地图边界和静态障碍 |
| `src/player/` | 训练角色移动、独立物理体和角色 E 八向显示 |
| `src/weapons/` | 独立长剑挂点、贴图变换与长剑动作数据 |
| `src/combat/` | 训练营动作状态机、矩形命中检测、伤害结算和程序化特效 |
| `src/enemies/` | 训练木桩、静态碰撞和受击显示 |
| `src/ui/` | 血条、动作键、暂停遮罩和调试面板 |
| `src/assets/` | 由 Vite 打包的占位图像和音频 |
| `tests/` | Vitest 输入、受击和事件注销检查 |

## 玩家与战斗接口

共享数据定义在 [contracts.ts](../src/core/contracts.ts)。[GameScene.ts](../src/scenes/GameScene.ts) 将每帧快照传给战斗控制器，随后应用移动和武器显示。

| 接口 | 约定 |
|---|---|
| `InputManager.sample(origin)` / `GameScene.inputSnapshot` | 每次玩法更新采样一次。包括单位移动向量、鼠标世界坐标、角色朝向和动作键状态。`aim` 取最近一次非零移动方向，初始向上。鼠标坐标仅保留在 `pointerWorld`，不影响朝向或攻击 |
| `InputSnapshot.buttons` | `attack`、`weaponSpecial`、`dodge`、`skill1` 到 `skill3` 分别记录 `held`、`pressed`、`released`。第一关技能输入依次对应 `Q`、`E`、`R`。训练营将 `R` 留给木桩重置，左键与 `J` 合并为攻击。两场景均用空格或 `Shift` 闪避。两帧之间的一次短按可同时产生按下和松开 |
| `PlaceholderPlayer.position` / `body` | 位置取 Arcade 碰撞体中心。动作系统将它作为攻击原点，速度用 px/s |
| `WeaponMount.update(origin, aim, grip?, pose?)` | 长剑贴图的握柄对齐可选的手心世界坐标。未传入时从物理中心沿武器方向偏移配置距离。旋转始终取武器方向向量的弧度角，贴图默认朝世界 +X |
| `Damageable.takeDamage({ amount, sourceId })` | 接收正有限伤害，返回实际扣血、当次是否击败与剩余生命值。零血木桩保留碰撞，可用 `R` 重置 |
| `GameScene.targets` | 训练木桩数组。按木桩中心 `position` 判断攻击命中，静态碰撞体仅用于阻挡移动 |
| `GameScene.setPlayerHealth(health)` | 同步角色生命值快照到 HUD |

世界坐标以 px 表示，向右和向下为正方向。物理按 60 Hz 步进，场景时间和 `delta` 以 ms 表示。移动速度由物理积分；角色、武器和物理体可独立替换。

`BootScene` 预载角色 E 的待机图、跑步图、攻击图和闪避图。两场景的 `PlaceholderPlayer` 根据移动输入选取八向帧，松键后保留最后有效朝向，创建或重开时朝上。剑柄跟随手心移动。左右及左下、右下上挑的剑身平滑上扬至 45°，保持至第三段蓄力结束，下劈落地前回到水平。两段交接时保持同一人物帧与握点。正面举剑时剑身保持在前层，剑尖向脸侧偏出，下劈时回正。其余方向的剑身沿起手方向。显示角度不影响判定方向。朝上、左上、右上时长剑位于角色后层。[RunCycle](../src/player/RunCycle.ts) 按碰撞结算后的实际位移推进跑步循环，转向时延续步频。松键立即回到待机，持续顶墙时在短暂的物理步进间隔后停步。

[AttackPose](../src/player/AttackPose.ts) 根据当前段的前摇、生效和后摇时间选择全身帧和视觉位移。攻击帧优先于跑步帧，收招后恢复移动或待机，闪避取消时立即切换为闪避帧。跨步和起身仅改变显示位置，不移动物理体。日曜广场连续挥剑依次播放突刺、上挑、下劈，保留首关原有时长与伤害。待机、移动或挥剑后摇时可闪避，清空连段和剑气。两场景共用 [Dodge](../src/combat/Dodge.ts) 锁定方向和计算无敌时间。广场敌人在无敌期间仍正常出招，命中不扣血，也不触发受伤保护。

训练营和日曜广场在角色显示更新后读取 `PlaceholderPlayer.weaponGrip`，逐帧对齐剑柄。长剑由 `WeaponMount` 独立绘制，其他角色也可提供手心坐标，或使用默认偏移。伤害判定仍以物理中心为原点。美术规格及回退顺序见 [素材清单](assets.md)。

## 训练营战斗

- [CombatController](../src/combat/CombatController.ts) 只使用场景传入的秒数。场景限制单次步长，失焦暂停并清空按键，按 `Esc` 恢复冻结的动作。重建场景时重新创建控制器。
- [动作表](../src/weapons/longswordAttacks.ts) 按连段排列，启动时校验。总时长、生效区间、连招窗口 `combo`、取消窗口 `cancel` 均以秒表示。三段均沿起手方向判定。上挑和下劈保留突刺矩形靠近人物的一半，近边和宽度不变。`hitbox.length` 沿朝向，`width` 垂直于朝向，`centerOffset` 是玩家物理中心到矩形中心的前向距离，单位均为世界像素。两场景共用长剑动作表的各段判定框，尺寸和位置由[突刺配置](../src/config/combat.ts)推导。日曜广场保留[独立的伤害与时长](../src/config/academy.ts)。武器可通过构造参数传入另一组动作。
- 待机时按攻击进入首段，起手锁定人物朝向。单槽缓存由当前段的动作时间判断过期，重复输入不延长有效期。窗口开启后消费一次，末段无下一段。每次换段清空命中集合并重新锁向。
- 两场景从攻击前摇到后摇结束都按 `attackMoveSpeedMultiplier` 缩放移动速度。闪避取消立即切换到闪避速度。
- 闪避期间按 Arcade 实际物理步长推进动作计时。位移速度为基础移动速度乘以 `dodgeSpeedMultiplier`，障碍和边界仍会阻挡移动。[DodgePose](../src/player/DodgePose.ts) 按锁定的位移方向与动作进度选帧，双臂后摆时隐藏长剑，结束后恢复持剑。
- 取消窗口内闪避优先于消费缓存。闪避清空连段，锁定移动方向或角色后方，期间忽略攻击和闪避。`isInvulnerable` 供 HUD 和后续受伤逻辑读取。基础攻击、增伤、缓存时长和闪避参数见 [combat.ts](../src/config/combat.ts)。
- [AttackResolver](../src/combat/AttackResolver.ts) 在生效区间按玩家物理中心、锁定方向和目标中心判定，每段按目标 ID 去重。伤害为基础攻击 × 动作倍率 ×（1 + 增伤）。本轮未检测墙体遮挡。
- [CombatFeedback](../src/combat/CombatFeedback.ts) 根据控制器状态绘制独立于剑身角度的剑光。两场景通过 [SwordTrail](../src/combat/SwordTrail.ts) 从剑尖绘制直线突刺剑气，完全伸展时尖端超出剑尖 30 个世界像素，伤害距离仍取动作配置。八个方向的上挑、下劈在武器更新后采样 `WeaponMount.tip` 世界坐标，沿剑尖轨迹绘制拖尾。下劈落地冲击环以当帧剑尖为中心。侧向与斜向共用轨迹平滑处理，命中后显示实际扣血与冲击效果。表现层不推进动作，调试面板只读取状态。
- [DebugPanel](../src/ui/DebugPanel.ts) 读取控制器的 `rangeAttack`、`attackPhase` 和锁定方向，以玩家物理中心为原点画出判定范围。木桩中心覆盖提示复用 `inAttack`，不会触发伤害。待机预览首段，闪避隐藏范围。

## 局内事件和生命周期

每次训练使用一个新的 [GameEvents](../src/core/GameEvents.ts) 实例。`on(event, handler)` 返回注销函数。

| 事件 | 数据 | 生产方与当前消费方 |
|---|---|---|
| `player:health` | `HealthState` | `GameScene.setPlayerHealth` → HUD |
| `target:damaged` | `{ targetId, request, result }` | 木桩实际扣血后 → 木头响声、命中特效和最近命中记录 |
| `pause:changed` | `boolean` | `GameScene` → 暂停遮罩 |

`Esc`、`T`、`R`、`F3`、`F2` 和 `M` 由 `UIScene` 路由。训练营右上角的返回按钮与 `M` 共用菜单入口。暂停期间 UI 继续运行，玩法按键状态清空。`T` 停止 UI 并重启玩法场景，双方的关闭回调注销事件订阅及输入监听，Phaser 释放本轮场景对象与物理碰撞器。音频管理器释放本轮仍在播放的声音。

## 后续分工

成员 A 接管 `player/` 和 `weapons/`，维护 `combat/`，后续加入 `skills/` 和 `upgrades/`。技能效果、动作状态、命中判定、角色受伤和强化由 A 落地时与 B 核对。成员 B 继续负责场景、敌人、关卡、HUD 和资源。替换资源入口见 [素材清单](assets.md)。

## 第一关

`BootScene` 预载资源并启动 `MenuScene`。菜单分别进入 `AcademyScene` 和训练场 `GameScene`。第一关与训练场各自创建输入管理器、角色、长剑挂点和物理世界，使用现有 `InputSnapshot`、`WeaponMount.update`、`Health` 与 `Damageable` 约定。

| 模块 | 职责 |
|---|---|
| [academy.ts](../src/config/academy.ts) | 广场边界、出生位置、波次和战斗数值。距离用 px，速度用 px/s，计时用 ms |
| [AcademyScene.ts](../src/scenes/AcademyScene.ts) | 组装场景，推进出生预警、战斗、清场与失败状态，并向 HUD 推送生命和剩余敌人数 |
| [AcademyRobot.ts](../src/enemies/AcademyRobot.ts) | 追击、预警、攻击及恢复。橙色圆形和紫色线形预警对应各自的命中范围 |
| [AcademySlash.ts](../src/levels/AcademySlash.ts) | 首关简化挥剑，通过 `Damageable.takeDamage` 结算，单次挥剑对同一目标最多扣血一次 |
| [AcademyHud.ts](../src/ui/AcademyHud.ts) | 波次、生命、暂停、失败和强化菜单。卡片选中状态只在当前弹窗内使用 |

场景暂停时冻结物理、战斗计时与补间，清空玩家输入。波次结束时清空物理敌人组，当前场景复用组碰撞器。场景关闭时注销输入监听，Phaser 释放剩余场景对象、补间及碰撞器。第一关和训练场的 `T` 均重建当前玩法现场，`M` 返回菜单。
