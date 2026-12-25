# 架构与共享接口

## 模块职责

| 路径 | 已实现的职责 |
|---|---|
| `src/main.ts` | 初始化 Phaser、固定逻辑画布、窗口适配和 Arcade Physics |
| `src/scenes/` | `BootScene` 加载资源，`GameScene` 组装玩法对象，`UIScene` 管理界面和训练场快捷键 |
| `src/story/` | 章节台词、演出事件、说话人和委托数据 |
| `src/core/` | 输入快照、共享类型、生命值、局内事件、资源键和音频播放 |
| `src/config/game.json` | 地图边界、出生点、速度、碰撞尺寸、生命值、挂点距离和音量 |
| `src/levels/` | 训练场、广场、庭院地图及边界和静态障碍 |
| `src/player/` | 训练角色移动、独立物理体和角色 E 八向显示 |
| `src/weapons/` | 独立长剑挂点、贴图变换与长剑动作数据 |
| `src/combat/` | 共享动作状态机、矩形命中检测、伤害结算和程序化特效 |
| `src/enemies/` | 训练木桩、庭院异种、静态碰撞和受击显示 |
| `src/ui/` | 血条、动作键、暂停遮罩和调试面板 |
| `src/assets/` | 由 Vite 打包的占位图像和音频 |
| `tests/` | Vitest 输入、受击和事件注销检查 |

## 玩家与战斗接口

共享数据定义在 [contracts.ts](../src/core/contracts.ts)。[GameScene.ts](../src/scenes/GameScene.ts)、`AcademyScene` 和 `SkyGardenScene` 将每帧快照传给战斗控制器，随后应用移动和武器显示。

| 接口 | 约定 |
|---|---|
| `InputManager.sample(origin)` / `GameScene.inputSnapshot` | 每次玩法更新采样一次。包括单位移动向量、鼠标世界坐标、角色朝向和动作键状态。`aim` 取最近一次非零移动方向，初始向上。`pointerWorld` 为当前鼠标世界坐标，可选的 `actionPoints` 保存按键时的世界坐标。左键与 Q/E 使用玩家物理中心到鼠标世界坐标的单位向量，360° 连续瞄准，移动和待机只读 `aim`。训练营 J、鼠标离开画布或与原点重合时沿用移动朝向。逐次点击连击缓存方向，长按连击每段起手取当前指针 |
| `InputSnapshot.buttons` | `attack`、`weaponSpecial`、`dodge`、`skill1` 到 `skill3` 分别记录 `held`、`pressed`、`released`。主动技能对应 `Q`、`E`，庭院和广场 `R` 预留。训练营将 `R` 留给木桩重置，左键与 `J` 合并为攻击。三个场景均用空格或 `Shift` 闪避。两帧之间的一次短按可同时产生按下和松开 |
| `PlaceholderPlayer.position` / `body` | 位置取 Arcade 碰撞体中心。动作系统将它作为攻击原点，速度用 px/s |
| `WeaponMount.update(origin, aim, grip?, pose?)` | 长剑贴图的握柄对齐可选的手心世界坐标。未传入时从物理中心沿武器方向偏移配置距离。旋转由朝向与当前动作姿势共同决定，贴图默认朝世界 +X |
| `Damageable.takeDamage({ amount, sourceId })` | 接收正有限伤害，返回实际扣血、当次是否击败与剩余生命值。零血木桩保留碰撞，可用 `R` 重置 |
| `GameScene.targets` | 训练木桩数组。按木桩中心 `position` 判断攻击命中，静态碰撞体仅用于阻挡移动 |
| `GameScene.setPlayerHealth(health)` | 同步角色生命值快照到 HUD |

世界坐标以 px 表示，向右和向下为正方向。物理按 60 Hz 步进，场景时间和 `delta` 以 ms 表示。移动速度由物理积分；角色、武器和物理体可独立替换。

`BootScene` 预载角色 E 的待机图、跑步图、攻击图和闪避图。三个场景的 `PlaceholderPlayer` 根据移动输入选取八向帧，松键后保留最后有效朝向，创建或重开时朝上。[Facing](../src/player/Facing.ts) 将瞄准角映射到最近的八向人物帧，用于姿势和遮挡。剑柄跟随手心，突刺与突进在腰高对齐瞄准线。左右和斜下的上挑以 45° 举剑、水平落剑为基准，叠加实际瞄准角与人物帧方向的差值。两段交接时保持同一人物帧与握点。正面举剑时剑身保持在前层，剑尖向脸侧偏出，下劈时回正。其余方向的剑身沿起手方向。显示角度不影响判定方向。朝上、左上、右上时长剑位于角色后层。[RunCycle](../src/player/RunCycle.ts) 按碰撞结算后的实际位移推进跑步循环，转向时延续步频。松键立即回到待机，持续顶墙时在短暂的物理步进间隔后停步。

[AttackPose](../src/player/AttackPose.ts) 根据当前段的前摇、生效和后摇时间选择全身帧和视觉位移。攻击帧优先于跑步帧，收招后恢复移动或待机，闪避取消时立即切换为闪避帧。跨步和起身仅改变显示位置，不移动物理体。日曜广场连续挥剑依次播放突刺、上挑、下劈，保留首关动作时长，伤害采用共用倍率。待机、移动或挥剑后摇时可闪避，清空连段和普攻剑光。已发出的月牙继续飞行。三个场景共用 [Dodge](../src/combat/Dodge.ts) 锁定方向和计算无敌时间。庭院与广场的敌人在玩家无敌期间仍正常出招，命中不扣血，也不触发受伤保护。

训练营、空中庭院和日曜广场在角色显示更新后读取 `PlaceholderPlayer.weaponGrip`，逐帧对齐剑柄。长剑由 `WeaponMount` 独立绘制，其他角色也可提供手心坐标，或使用默认偏移。伤害判定仍以物理中心为原点。美术规格及回退顺序见 [素材清单](assets.md)。

## 三个场景的战斗与构筑

- [CombatController](../src/combat/CombatController.ts) 只使用场景传入的秒数。场景限制单次步长，失焦暂停并清空按键，按 `Esc` 恢复冻结的动作。重建场景时重新创建控制器。
- [动作表](../src/weapons/longswordAttacks.ts) 按连段排列，启动时校验。总时长、生效区间、连招窗口 `combo`、取消窗口 `cancel` 均以秒表示。三段均沿起手方向判定。上挑和下劈保留突刺矩形靠近人物的一半，近边和宽度不变。`hitbox.length` 沿朝向，`width` 垂直于朝向，`centerOffset` 是玩家物理中心到矩形中心的前向距离，单位均为世界像素。三个场景共用长剑动作表的各段判定框，尺寸和位置由[突刺配置](../src/config/combat.ts)推导。日曜广场保留[独立的动作时长](../src/config/academy.ts)。武器可通过构造参数传入另一组动作。
- 待机时按攻击进入首段，起手锁定人物朝向。单槽缓存由当前段的动作时间判断过期，重复输入不延长有效期。窗口开启后消费一次，末段无下一段。每次换段清空命中集合并重新锁向。
- 三个场景从普攻前摇到后摇结束，不受移动键影响，自动沿本段锁定的 `combat.facing` 前进，按 `attackMoveSpeedMultiplier` 缩放当前移速。下一段切换到新的瞄准方向，收招恢复移动键方向。闪避取消立即切换到闪避速度。
- 闪避期间按 Arcade 实际物理步长推进动作计时。位移速度为基础移动速度乘以 `dodgeSpeedMultiplier`，障碍和边界仍会阻挡移动。[DodgePose](../src/player/DodgePose.ts) 按锁定的位移方向与动作进度选帧，双臂后摆时隐藏长剑，结束后恢复持剑。
- 取消窗口内闪避优先于消费缓存。闪避清空连段，锁定移动方向或角色后方，期间忽略攻击和闪避。`isInvulnerable` 供 HUD 和后续受伤逻辑读取。基础攻击、增伤、缓存时长和闪避参数见 [combat.ts](../src/config/combat.ts)。
- [AttackResolver](../src/combat/AttackResolver.ts) 在生效区间按玩家物理中心、锁定方向和目标中心判定，每段按目标 ID 去重。扣血统一经过下述伤害结算器。本轮未检测墙体遮挡。
- [CombatFeedback](../src/combat/CombatFeedback.ts) 根据控制器状态绘制独立于剑身角度的剑光。三个场景通过 [SwordTrail](../src/combat/SwordTrail.ts) 从剑尖绘制直线突刺剑气，完全伸展时尖端超出剑尖 30 个世界像素，伤害距离仍取动作配置。八个方向的上挑、下劈在武器更新后采样 `WeaponMount.tip` 世界坐标，沿剑尖轨迹绘制拖尾。下劈落地冲击环以当帧剑尖为中心。侧向与斜向共用轨迹平滑处理，命中后显示实际扣血与冲击效果。表现层不推进动作，调试面板只读取状态。
- [HitStop](../src/combat/HitStop.ts) 仅在普攻或伤害技能命中敌人、训练木桩且实际扣血时触发。下一帧起按秒冻结物理、补间与战斗更新，保留输入，同帧多目标取最长时间。下劈顿帧更长，参数见[战斗配置](../src/config/combat.ts)。
- [EnemyRecoil](../src/enemies/EnemyRecoil.ts) 通过 `CombatTarget.knockback(origin, distance, stunSeconds)` 独立控制击退和硬直。突刺只覆盖移动速度，保留敌人的攻击进度，上挑不改变敌人状态，下劈原地打断并硬直。伤害技能保留击退和硬直，回旋斩距离见[技能配置](../src/config/build.ts)。
- [PlayerImpact](../src/combat/PlayerImpact.ts) 在庭院和广场的受伤结算通过后读取攻击者位置，按来向播放[受击动作](../src/player/HitReaction.ts)。只扣护盾时显示蓝色冲击。扣血时 `CombatController.stagger` 中断普攻、连招缓存、施法或闪避的非无敌阶段，已发射弹道、增益和冷却继续推进。角色沿远离攻击者的方向减速击退，来源重合时沿当前朝向的反方向退。击退按 Arcade Physics 的 `worldstep` 推进，碰墙截停，暂停冻结。击退先于硬直结束，角色屈膝后恢复输入，收势与待机、跑步衔接。距离和时长见[战斗配置](../src/config/combat.ts)，场景保留原受伤保护。
- [SkillPose](../src/player/SkillPose.ts) 从施法时间计算显示方向和握剑帧。回旋斩转身不会改写输入朝向。超载即时生效，举剑可被下一动作打断。[SkillEffects](../src/combat/SkillEffects.ts) 按实际位移记录突进残影，按剑尖采样绘制回旋刀光，按增益剩余时间绘制红色粒子。月牙剑气以起手时的精确瞄准方向为横斩轴。[CrescentEffect](../src/combat/CrescentEffect.ts) 在出刃帧记录剑尖世界坐标，沿锁定方向绘制月牙。出刃时调整身体重心，使剑尖对准腰高处的投射轴。绘制与伤害共用 [CrescentShape](../src/skills/CrescentShape.ts) 的展开比例和内外弧，按目标中心检测前后两帧间主刃扫过的区域，光晕和尾迹不造成伤害。判定从角色物理中心扫至剑尖的地面投影，再按配置速度前进到总射程，沿途检查障碍，同次施法对每个目标最多结算一次。
- [DebugPanel](../src/ui/DebugPanel.ts) 读取控制器的 `rangeAttack`、`attackPhase` 和锁定方向，以玩家物理中心为原点画出判定范围。木桩中心覆盖提示复用 `inAttack`，不会触发伤害。待机预览首段，闪避隐藏普攻范围。训练营在创建时调用 `SkillController.enableRangeDebug()`，每次战斗更新记录 `damageAreas` 和命中去重前的目标覆盖名单。调试界面在 `POST_STEP` 读取当帧所有范围，包括已消失投射物的最后一段。月牙轮廓复用 `crescentSpan`，金线为剑气高度投影，绿线为地面实际判定。暂停时保留当前帧。

### 属性、技能与交易

- [PlayerStats](../src/player/PlayerStats.ts) 按来源汇总常驻、限时修正并生成只读属性。每段普攻起手锁定攻速，伤害按命中时的属性计算。最大生命调整和治疗由 [Health](../src/core/Health.ts) 应用。
- [DamageResolver](../src/combat/DamageResolver.ts) 按出招实例、段和目标去重。先计算固定伤害与攻击倍率，再应用分类增伤、暴击、防御、最终减伤，取整后先扣盾再扣血。场景发布 `combat:hit`，载荷为该模块的 `Hit`，含暴击、吸收量、实际扣血与击杀标记。木桩保留原有 `target:damaged` 反馈。
- [SkillController](../src/skills/SkillController.ts) 接收按下沿和锁定方向，推进技能、冷却与弹道。闪避在可取消窗口优先。技能与商品参数见 [build.ts](../src/config/build.ts)。[CombatView](../src/combat/CombatView.ts) 共用角色、长剑、技能特效与双栏显示。
- [RunState](../src/upgrades/RunState.ts) 管理属性、生命、技能、金币和报价。整备交易按局、轮次、阶段和版本校验，确认前不扣款。离店调用 `depart`，清空冷却和库存，返回下一战或 Boss 阶段。日曜广场以同场重战验证继承，第四轮返回菜单。训练营另建独立实例。
- [BuildPanel](../src/ui/BuildPanel.ts) 处理开局、奖励、换装、属性和商店。整备时冻结战斗。只有同一控件上的按下与松开才会确认，避免清场长按触发奖励。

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
| [AcademySlash.ts](../src/levels/AcademySlash.ts) | 将广场毫秒配置转换为共享控制器所用的秒制动作表，保留长按连段 |
| [AcademyHud.ts](../src/ui/AcademyHud.ts) | 波次、生命、暂停与失败。技能和奖励由 BuildPanel 展示 |

场景暂停时冻结物理、战斗计时与补间，清空玩家输入。波次结束时清空物理敌人组，当前场景复用组碰撞器。场景关闭时注销输入监听，Phaser 释放剩余场景对象、补间及碰撞器。第一关和训练场的 `T` 均重建当前玩法现场，`M` 返回菜单。

## 第一章序幕与空中庭院

`BootScene` 预载资源后启动 `MenuScene`。选择「播放第一章序幕」会进入 [StoryScene.ts](../src/scenes/StoryScene.ts)。[chapterOne.ts](../src/story/chapterOne.ts) 定义背景、全景题字、台词、通讯开启和任务出口。[StoryDialogue.ts](../src/ui/StoryDialogue.ts) 根据台词类型控制姓名栏并添加字幕标点。剧情场景用场景时间逐字显示，确认键或左键先补全当前台词，下一次才推进。自动换景、全景停留与通讯终端亮起期间暂停接收推进输入。章节数据和字幕约定见 [游戏台本编写规则](游戏台本编写规则.md)。

[StoryAudio.ts](../src/story/StoryAudio.ts) 在进入序幕时预载音轨。背景事件触发开场空气声和校园铃声，日常音乐按场景时钟延后进入。序幕结束时音乐淡出，场景关闭时释放声音实例和推进输入监听。

[全局音量控件](../src/ui/masterVolume.ts) 直接调节 Phaser 游戏实例的主音量，适用于正在播放和随后创建的音乐与音效。浏览器本地存储保留最近设置，场景切换时沿用该音量。

[MissionScene.ts](../src/scenes/MissionScene.ts) 从同一数据文件读取委托信息，确认出勤后启动 `SkyGardenScene`。主菜单也有空中庭院与训练营的独立入口。空中庭院的异种与可破坏障碍都提供 `CombatTarget`。

| 模块 | 职责 |
|---|---|
| [skyGarden.ts](../src/config/skyGarden.ts) | 三张地图的地砖、障碍、入口、出口、波次以及战斗参数。距离用 px，速度用 px/s，动作计时用 ms |
| [SkyGardenMap.ts](../src/levels/SkyGardenMap.ts) | 以同一份网格绘制平台和泳池、布置 Arcade 静态碰撞。障碍破坏时同步清除外观和碰撞，将该格恢复为地砖并使追击距离缓存失效 |
| [SkyGardenScene.ts](../src/scenes/SkyGardenScene.ts) | 组装地图、敌群与战斗控制器。悬空花廊的同波敌群按距离和视线分别激活。全部波次清空后选择奖励，离开商店后开放出口 |
| [GardenMonster.ts](../src/enemies/GardenMonster.ts) | 浮游体近身圆形预警、晶爪兽直线冲刺、鸣铃花远程落点。护栏和障碍物约束追击与冲刺 |
| [SkyGardenHud.ts](../src/ui/SkyGardenHud.ts) | 生命、闪避、波次、首关教程及暂停菜单。通讯台词沿用章节数据，按台词类型呈现 |

`CombatView` 通过 `CombatFeedback` 同步角色和剑身，`BuildPanel` 负责初始技能、共鸣奖励和商店。

进入下一张地图时场景传递区域序号与同一个 `RunState`，保留生命、技能、常驻属性与金币，重置临时增益、护盾和冷却，重新建立战斗对象及镜头边界。镜头随角色平滑移动，输入层通过主镜头换算鼠标世界坐标，HUD 和弹窗固定在视口。暂停时冻结物理、战斗计时、镜头与补间，清空玩家输入。场景关闭时注销输入监听，Phaser 释放场景对象、补间及碰撞器。空中庭院的 `T` 从第一张地图重新出勤，训练营的 `T` 重开训练。两处均可用 `M` 返回主菜单。

空中庭院按需加载普通战斗曲。每张地图的第一波敌人出现时开始循环，波次间持续播放，区域清场或出勤失败时淡出。音乐随关卡暂停和恢复，并由 [AudioManager.ts](../src/core/AudioManager.ts) 在关卡关闭时释放。
