# 架构与共享接口

## 模块职责

| 路径 | 已实现的职责 |
|---|---|
| `src/main.ts` | 初始化 Phaser、固定逻辑画布、窗口适配和 Arcade Physics |
| `src/scenes/` | `BootScene` 加载资源，`GameScene` 组装玩法对象，`UIScene` 管理界面和训练场快捷键 |
| `src/core/` | 输入快照、共享类型、生命值、局内事件、资源键和音频播放 |
| `src/story/` | 章节台词、演出事件、说话人和委托数据 |
| `src/config/game.json` | 地图边界、出生点、速度、碰撞尺寸、生命值、挂点距离和音量 |
| `src/levels/` | 程序化训练场、地图边界和静态障碍 |
| `src/player/` | 共用角色移动、独立物理体、朝雾凛与结城紫苑的八向显示和持剑挂点 |
| `src/weapons/` | 独立长剑挂点、贴图变换与长剑动作数据 |
| `src/combat/` | 训练营与空中庭院共用的动作状态机、矩形命中检测、伤害结算和程序化特效 |
| `src/enemies/` | 训练木桩、日曜广场机器人、空中庭院异种的行为、攻击与受击表现 |
| `src/ui/` | 血条、动作键、暂停遮罩和调试面板 |
| `src/assets/` | 由 Vite 打包的占位图像和音频 |
| `tests/` | Vitest 输入、受击和事件注销检查 |

## 玩家与战斗接口

共享数据定义在 [contracts.ts](../src/core/contracts.ts)。训练营的 [GameScene.ts](../src/scenes/GameScene.ts) 与空中庭院的 [SkyGardenScene.ts](../src/scenes/SkyGardenScene.ts) 将每帧快照传给同一套战斗控制器，随后应用移动和武器显示。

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

`BootScene` 预载角色 E 的待机图、跑步图、攻击图和闪避图。`PlaceholderPlayer` 根据移动输入选取八向帧，松键后保留最后有效朝向，创建或重开时朝上。剑柄跟随手心移动。左右及左下、右下上挑的剑身平滑上扬至 45°，保持至第三段蓄力结束，下劈落地前回到水平。两段交接时保持同一人物帧与握点。正面举剑时剑身保持在前层，剑尖向脸侧偏出，下劈时回正。其余方向的剑身沿起手方向。显示角度不影响判定方向。朝上、左上、右上时长剑位于角色后层。[RunCycle](../src/player/RunCycle.ts) 按碰撞结算后的实际位移推进跑步循环，转向时延续步频。松键立即回到待机，持续顶墙时在短暂的物理步进间隔后停步。

[AttackPose](../src/player/AttackPose.ts) 根据当前段的前摇、生效和后摇时间选择全身帧和视觉位移。攻击帧优先于跑步帧，收招后恢复移动或待机，闪避取消时立即切换为闪避帧。跨步和起身仅改变显示位置，不移动物理体。日曜广场连续挥剑依次播放突刺、上挑、下劈，保留原型的时长与伤害。待机、移动或挥剑后摇时可闪避，清空连段和剑气。三个玩法场景共用 [Dodge](../src/combat/Dodge.ts) 锁定方向和计算无敌时间。庭院和广场的敌人在无敌期间仍正常出招，玩家不会扣血或进入受伤保护。

训练营、空中庭院和日曜广场原型在角色显示更新后读取 `PlaceholderPlayer.weaponGrip`，逐帧对齐剑柄。长剑由 `WeaponMount` 独立绘制，其他角色也可提供手心坐标，或使用默认偏移。伤害判定以物理中心为原点。美术规格及回退顺序见[素材清单](assets.md)。

训练场在 `GameScene.preload` 单独加载结城紫苑的图集和头像。角色切换在待机或移动时更新 `PlaceholderPlayer.character`，复用现有物理体、动作状态、长剑与伤害结算。`GameScene` 在重开前保存当前角色，返回主菜单时恢复默认选角。章节场景使用 `PlaceholderPlayer` 的默认外观。

## 共用战斗与训练调试

- [CombatController](../src/combat/CombatController.ts) 只使用场景传入的秒数。训练营失焦会自动暂停。两个场景都在暂停时清空按键，按 `Esc` 恢复冻结的动作，重建场景时重新创建控制器。
- [动作表](../src/weapons/longswordAttacks.ts) 按连段排列，启动时校验。总时长、生效区间、连招窗口 `combo`、取消窗口 `cancel` 均以秒表示。三段均沿起手方向判定。上挑和下劈保留突刺矩形靠近人物的一半，近边和宽度不变。`hitbox.length` 沿朝向，`width` 垂直于朝向，`centerOffset` 是玩家物理中心到矩形中心的前向距离，单位均为世界像素。训练营和空中庭院共用整套动作表。日曜广场复用判定框，保留[独立的伤害与时长](../src/config/academy.ts)。武器可通过构造参数传入另一组动作。
- 待机时按攻击进入首段，起手锁定人物朝向。单槽缓存由当前段的动作时间判断过期，重复输入不延长有效期。窗口开启后消费一次，末段无下一段。每次换段清空命中集合并重新锁向。
- 从攻击前摇到后摇结束按 `attackMoveSpeedMultiplier` 缩放移动速度。闪避取消立即切换到闪避速度。
- 闪避期间按 Arcade 实际物理步长推进动作计时。位移速度为基础移动速度乘以 `dodgeSpeedMultiplier`，障碍和边界仍会阻挡移动。[DodgePose](../src/player/DodgePose.ts) 按锁定的位移方向与动作进度选帧，双臂后摆时隐藏长剑，结束后恢复持剑。
- 取消窗口内闪避优先于消费缓存。闪避清空连段，锁定移动方向或角色后方，期间忽略攻击和闪避。`isInvulnerable` 供 HUD 和后续受伤逻辑读取。基础攻击、增伤、缓存时长和闪避参数见 [combat.ts](../src/config/combat.ts)。
- [AttackResolver](../src/combat/AttackResolver.ts) 在生效区间按玩家物理中心、锁定方向和目标中心判定，每段按目标 ID 去重。伤害为基础攻击 × 动作倍率 ×（1 + 增伤）。空中庭院用地图视线过滤参与判定的异种与障碍。
- [CombatFeedback](../src/combat/CombatFeedback.ts) 在训练营和空中庭院根据控制器状态更新角色帧、剑柄和剑光。各玩法场景通过 [SwordTrail](../src/combat/SwordTrail.ts) 从剑尖绘制直线突刺剑气，完全伸展时尖端超出剑尖 30 个世界像素，伤害距离取动作配置。八个方向的上挑、下劈在武器更新后采样 `WeaponMount.tip` 世界坐标，沿剑尖轨迹绘制拖尾。下劈落地冲击环以当帧剑尖为中心。侧向与斜向共用轨迹平滑处理，命中后显示实际扣血与冲击效果。表现层不推进动作，调试面板只读取状态。
- [DebugPanel](../src/ui/DebugPanel.ts) 读取控制器的 `rangeAttack`、`attackPhase` 和锁定方向，以玩家物理中心为原点画出判定范围。木桩中心覆盖提示复用 `inAttack`，不会触发伤害。待机预览首段，闪避隐藏范围。

## 局内事件和生命周期

每次训练使用一个新的 [GameEvents](../src/core/GameEvents.ts) 实例。`on(event, handler)` 返回注销函数。

| 事件 | 数据 | 生产方与当前消费方 |
|---|---|---|
| `player:health` | `HealthState` | `GameScene.setPlayerHealth` → HUD |
| `target:damaged` | `{ targetId, request, result }` | 木桩实际扣血后 → 木头响声、命中特效和最近命中记录 |
| `pause:changed` | `boolean` | `GameScene` → 暂停遮罩 |

`Esc`、`T`、`R`、`C`、`F3`、`F2` 和 `M` 由 `UIScene` 路由。右上角的角色切换和返回菜单按钮分别与 `C`、`M` 共用对应入口。暂停期间 UI 继续运行，玩法按键状态清空。`T` 停止 UI 并重启玩法场景，双方的关闭回调注销事件订阅及输入监听，Phaser 释放本轮场景对象与物理碰撞器。音频管理器释放本轮仍在播放的声音。

## 后续分工

成员 A 接管 `player/` 和 `weapons/`，维护 `combat/`，后续加入 `skills/` 和 `upgrades/`。技能效果、动作状态、命中判定、角色受伤和强化由 A 落地时与 B 核对。成员 B 继续负责场景、敌人、关卡、HUD 和资源。替换资源入口见 [素材清单](assets.md)。

## 第一章序幕与空中庭院

`BootScene` 预载资源后启动 `MenuScene`。选择「播放第一章序幕」会进入 [StoryScene.ts](../src/scenes/StoryScene.ts)。[chapterOne.ts](../src/story/chapterOne.ts) 定义背景、全景题字、台词、通讯开启和任务出口。[StoryDialogue.ts](../src/ui/StoryDialogue.ts) 根据台词类型控制姓名栏并添加字幕标点。剧情场景用场景时间逐字显示，确认键或左键先补全当前台词，下一次才推进。自动换景、全景停留与通讯终端亮起期间暂停接收推进输入。章节数据和字幕约定见 [游戏台本编写规则](游戏台本编写规则.md)。

[StoryAudio.ts](../src/story/StoryAudio.ts) 在进入序幕时预载音轨。背景事件触发开场空气声和校园铃声，日常音乐按场景时钟延后进入。序幕结束时音乐淡出，场景关闭时释放声音实例和推进输入监听。

[全局音量控件](../src/ui/masterVolume.ts) 直接调节 Phaser 游戏实例的主音量，适用于正在播放和随后创建的音乐与音效。浏览器本地存储保留最近设置，场景切换时沿用该音量。

[MissionScene.ts](../src/scenes/MissionScene.ts) 从同一数据文件读取委托信息，确认出勤后启动 `SkyGardenScene`。主菜单也有空中庭院与训练营的独立入口。空中庭院的异种与可破坏障碍都提供 `CombatTarget`。

| 模块 | 职责 |
|---|---|
| [skyGarden.ts](../src/config/skyGarden.ts) | 三张地图的地砖、障碍、入口、出口、波次以及战斗参数。距离用 px，速度用 px/s，动作计时用 ms |
| [SkyGardenMap.ts](../src/levels/SkyGardenMap.ts) | 以同一份网格绘制平台和泳池、布置 Arcade 静态碰撞。障碍破坏时同步清除外观和碰撞，将该格恢复为地砖并使追击距离缓存失效 |
| [GardenNavigation.ts](../src/levels/GardenNavigation.ts) | 按玩家所在格建立共享距离场。直接追击受阻时，检查距离更短的邻格及身体通行宽度。漫游和归位使用独立路线，绕过障碍并尽量跳过多余的拐点 |
| [SkyGardenScene.ts](../src/scenes/SkyGardenScene.ts) | 组装地图、敌群、孢子和战斗控制器。按存活异种清场，最后一波留出死亡演出时间，再展示残响选择 |
| [GardenAwareness.ts](../src/enemies/GardenAwareness.ts) | 以敌群为单位判断玩家距离和视线。发现玩家后用较大的追击维持距离和短暂宽限，脱离后结束追击 |
| [GardenIdleMotion.ts](../src/enemies/GardenIdleMotion.ts) | 按怪种和个体随机选择停留、水平往返和短程漫游。选择可达位置，转身前后短暂停顿。被引出出生区域的异种在离战后走回出生点 |
| [GardenMonster.ts](../src/enemies/GardenMonster.ts) | 待机、追击、蓄力、出招、后摇和死亡。浮游体弹撞、晶爪兽冲刺、鸣铃花扇射在蓄力开始时锁定路径。普通受击叠加短反馈，致死当帧撤去预警、攻击与碰撞 |
| [gardenMonsterSteering.ts](../src/enemies/gardenMonsterSteering.ts) | 合成追击、退步和异种间的让位。等待出招时也能主动散开，同点时按固定顺序给碰到的异种相反的让位方向 |
| [GardenAttackCadence.ts](../src/enemies/GardenAttackCadence.ts) | 分别为同群的起手和预计出手留出间隔。场景优先更新最久未起手的异种，减少前排反复抢占时机 |
| [gardenAttackPath.ts](../src/levels/gardenAttackPath.ts) | 按身体半宽或孢子半径截停攻击路径，预警和出招使用同一条路径。生效时扫过各更新间已走的路段，并用地图视线阻止隔墙判定 |
| [GardenSporeVolleys.ts](../src/enemies/GardenSporeVolleys.ts) | 管理已射出的孢子。每轮最多结算一次，已射出的孢子在施放者死亡后仍可飞行，清场或结算时收回 |
| [ExpeditionHud.ts](../src/ui/ExpeditionHud.ts) | 空中庭院和教学楼共用的生命、闪避、目标提示及弹窗。通讯台词沿用章节数据，按台词类型呈现 |

进入下一张地图时场景传递关卡序号和当前生命值，重新建立战斗对象及镜头边界。镜头随角色平滑移动，输入层通过主镜头换算鼠标世界坐标，HUD 和弹窗固定在视口。暂停时冻结物理、战斗计时、镜头与补间，清空玩家输入。场景关闭时注销输入监听，Phaser 释放场景对象、补间及碰撞器。空中庭院的 `T` 从第一张地图重新出勤，训练营的 `T` 重开训练。两处均可用 `M` 返回主菜单。

异种攻击按[空中庭院配置](../src/config/skyGarden.ts)推进，时间用毫秒，距离用世界像素，速度用世界像素/秒。弹撞和冲刺每次至多产生一次命中请求，孢子按整轮去重。命中请求统一由场景处理闪避无敌、受击保护和玩家扣血。同群间隔按蓄力和预计出手分别计算，浮游体与鸣铃花另有跨群的同类间隔。

待机移动和追击都按 Arcade Physics 结算后的身体中心位移选取四向立绘。静止和微小位移保留最近朝向，斜向边界留出缓冲以减少来回切帧。异种起手时根据锁定向量选取朝向，出招与后摇沿用该方向。发生斜向攻击时，四向贴图使用较接近的方向，预警、位移和判定沿同一个完整锁定向量。每种异种各方向共用显示比例，独立注册锚点以对齐身体下沿。

空中庭院按需加载普通战斗曲。每张地图的第一波敌人出现时开始循环，波次间持续播放，区域清场或出勤失败时淡出。音乐随关卡暂停和恢复，并由 [AudioManager.ts](../src/core/AudioManager.ts) 在关卡关闭时释放。

## 悬浮教学楼

空中庭院最后一个出口将当前生命值交给 [FloatingSchoolScene.ts](../src/scenes/FloatingSchoolScene.ts)。主菜单也可直接启动教学楼入口，使用默认满生命值。休息站选项确认后，用 `schoolArrival` 章节片段启动 `StoryScene`。片段使用已加载的教学楼入口背景，结束时把生命值和断裂走廊入口交还探索场景。

[floatingSchool.ts](../src/config/floatingSchool.ts) 定义单屏图片、地面边界、静态障碍、交互点和异种编组。[FloatingSchoolMap.ts](../src/levels/FloatingSchoolMap.ts) 按设计画布像素配置 Arcade 边界与碰撞。[SchoolTerrain.ts](../src/levels/SchoolTerrain.ts) 从同一组碰撞矩形生成可绕行的拐点，供寻路、视线及攻程截停使用。

[SchoolEncounter.ts](../src/enemies/SchoolEncounter.ts) 管理教学楼出生预警、存活计数和波次，复用庭院的敌群警戒、错峰与命中结算。两个大场景通过 [GardenBattlefield.ts](../src/levels/GardenBattlefield.ts) 向敌人提供寻路和攻击路径。棱镜卫士使用同一异种状态机，独立配置举盾减伤、锁向盾击和后摇。玩家攻击来源由出勤场景传入，沿用现有伤害请求。

地图图像按进入的地图加载。教学楼攻击调用出勤角色和长剑，交互由角色中心到下一交互点的距离触发。清空本关波次并确认残响后开放目标，晶化实验区在节点校准后再开放天台交互。暂停同时冻结战斗时钟和 Arcade Physics。场景关闭时注销键鼠监听，由 Phaser 释放场景碰撞器及特效。

[SchoolMusic.ts](../src/core/SchoolMusic.ts) 管理一轮教学楼调查的音乐实例和相对增益。休息站、`schoolArrival` 通讯和三张地图在转场时交接同一个实例，保留播放位置。通讯提示期间的短暂降音按音效实际时长计算。音乐跟随教学楼暂停和继续，调查结算后淡出，重开或返回主菜单时释放。增益以战斗音量为基准，并受全局音量滑块控制。
