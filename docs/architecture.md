# V0.1 架构与共享接口

## 模块职责

| 路径 | 已实现的职责 |
|---|---|
| `src/main.ts` | 初始化 Phaser、固定逻辑画布、窗口适配和 Arcade Physics |
| `src/scenes/` | `BootScene` 加载资源，`GameScene` 组装玩法对象，`UIScene` 管理界面和训练场快捷键 |
| `src/core/` | 输入快照、共享类型、生命值、局内事件、资源键和音频播放 |
| `src/story/` | 章节台词、演出事件、说话人和委托数据 |
| `src/config/game.json` | 地图边界、出生点、速度、碰撞尺寸、生命值、挂点距离和音量 |
| `src/levels/` | 程序化训练场、地图边界和静态障碍 |
| `src/player/` | 训练角色移动、独立物理体和角色 E 八向显示 |
| `src/weapons/` | 独立长剑挂点及贴图变换 |
| `src/enemies/` | 训练木桩、静态碰撞和受击显示 |
| `src/ui/` | 血条、动作键、暂停遮罩和调试面板 |
| `src/assets/` | 由 Vite 打包的占位图像和音频 |
| `tests/` | Vitest 输入、受击和事件注销检查 |

## 成员 A 的接入点

共享数据定义在 [contracts.ts](../src/core/contracts.ts)。成员 A 可以从 [GameScene.ts](../src/scenes/GameScene.ts) 当前的组装位置接入玩家控制器和武器，同一帧把快照传给动作逻辑。

| 接口 | 约定 |
|---|---|
| `InputManager.sample(origin)` / `GameScene.inputSnapshot` | 每次玩法更新采样一次。包括单位移动向量、鼠标世界坐标、单位瞄准方向和动作键状态。鼠标首次进入画布前坐标为 `null`，瞄准默认朝右 |
| `InputSnapshot.buttons` | `attack`、`weaponSpecial`、`dodge`、`skill1` 到 `skill3` 分别记录 `held`、`pressed`、`released`。技能输入依次对应 `Q`、`E`、`R`。两帧之间的一次短按可同时产生按下和松开 |
| `PlaceholderPlayer.position` / `body` | 位置取 Arcade 碰撞体中心。动作系统将它作为瞄准原点，速度用 px/s |
| `WeaponMount.update(origin, aim, grip?)` | 长剑贴图的握柄对齐可选的手心世界坐标。未传入时从物理中心沿瞄准方向偏移配置距离。旋转始终取单位瞄准向量的弧度角，贴图默认朝世界 +X |
| `Damageable.takeDamage({ amount, sourceId })` | 接收正有限伤害，返回实际扣血、当次是否击败与剩余生命值。零血木桩保留碰撞，可用 `T` 重置 |
| `GameScene.targets` | 训练木桩数组。可将木桩的 `collider` 用作命中检测对象，再调用受击接口 |
| `GameScene.setPlayerHealth(health)` | 同步角色生命值快照到 HUD |

世界坐标以 px 表示，向右和向下为正方向。物理按 60 Hz 步进，场景时间和 `delta` 以 ms 表示。移动速度由物理积分；角色、武器和物理体可独立替换。

`BootScene` 预载角色 E 的待机图和跑步图。`PlaceholderPlayer` 根据移动向量选取朝向，松键后保留最后朝向，创建或重开时朝右下。[RunCycle](../src/player/RunCycle.ts) 按碰撞结算后的实际位移推进跑步循环，转向时延续步频。松键立即回到待机，持续顶墙时在短暂的物理步进间隔后停步。

训练营和日曜广场在角色显示更新后读取 `PlaceholderPlayer.weaponGrip`，逐帧对齐剑柄。长剑由 `WeaponMount` 独立绘制，其他角色也可提供手心坐标，或使用默认偏移。瞄准与伤害判定仍以物理中心为原点。美术规格及回退顺序见 [素材清单](assets.md)。

## 局内事件和生命周期

每次训练使用一个新的 [GameEvents](../src/core/GameEvents.ts) 实例。`on(event, handler)` 返回注销函数。

| 事件 | 数据 | 生产方与当前消费方 |
|---|---|---|
| `player:health` | `HealthState` | `GameScene.setPlayerHealth` → HUD |
| `target:damaged` | `{ targetId, request, result }` | 木桩实际扣血后 → 木头响声 |
| `pause:changed` | `boolean` | `GameScene` → 暂停遮罩 |

`Esc`、`T`、`F2` 和 `M` 由 `UIScene` 路由。训练营右上角的返回按钮与 `M` 共用菜单入口。暂停期间 UI 继续运行，玩法按键状态清空。`T` 停止 UI 并重启玩法场景，双方的关闭回调注销事件订阅及输入监听，Phaser 释放本轮场景对象与物理碰撞器。音频管理器释放本轮仍在播放的声音。

## 后续分工

成员 A 接管 `player/` 和 `weapons/`，随正式逻辑加入 `combat/`、`skills/` 和 `upgrades/`。技能效果、动作状态、命中判定、角色受伤和强化由 A 落地时与 B 核对。成员 B 继续负责场景、敌人、关卡、HUD 和资源。替换资源入口见 [素材清单](assets.md)。

## 第一章序幕与第一关

`BootScene` 预载资源后启动 `MenuScene`。选择「播放第一章序幕」会进入 [StoryScene.ts](../src/scenes/StoryScene.ts)。[chapterOne.ts](../src/story/chapterOne.ts) 定义背景、全景题字、台词、通讯开启和任务出口。[StoryDialogue.ts](../src/ui/StoryDialogue.ts) 根据台词类型控制姓名栏并添加字幕标点。剧情场景用场景时间逐字显示，确认键或左键先补全当前台词，下一次才推进。自动换景、全景停留与通讯终端亮起期间暂停接收推进输入。章节数据和字幕约定见 [游戏台本编写规则](游戏台本编写规则.md)。

[MissionScene.ts](../src/scenes/MissionScene.ts) 从同一数据文件读取委托信息，确认出勤后启动 `AcademyScene`。任务界面可返回主菜单。主菜单也有 `AcademyScene` 和训练场 `GameScene` 的独立入口。第一关与训练场各自创建输入管理器、角色、长剑挂点和物理世界，使用现有 `InputSnapshot`、`WeaponMount.update`、`Health` 与 `Damageable` 约定。

| 模块 | 职责 |
|---|---|
| [academy.ts](../src/config/academy.ts) | 广场边界、出生位置、波次和战斗数值。距离用 px，速度用 px/s，计时用 ms |
| [AcademyScene.ts](../src/scenes/AcademyScene.ts) | 组装场景，推进出生预警、战斗、清场与失败状态，并向 HUD 推送生命和剩余敌人数 |
| [AcademyRobot.ts](../src/enemies/AcademyRobot.ts) | 追击、预警、攻击及恢复。橙色圆形和紫色线形预警对应各自的命中范围 |
| [AcademySlash.ts](../src/levels/AcademySlash.ts) | 首关简化挥剑，通过 `Damageable.takeDamage` 结算，单次挥剑对同一目标最多扣血一次 |
| [AcademyHud.ts](../src/ui/AcademyHud.ts) | 波次、生命、暂停、失败和强化菜单。卡片选中状态只在当前弹窗内使用 |

场景暂停时冻结物理、战斗计时与补间，清空玩家输入。波次结束时清空物理敌人组，当前场景复用组碰撞器。场景关闭时注销输入监听，Phaser 释放剩余场景对象、补间及碰撞器。第一关和训练场的 `T` 均重建当前玩法现场，`M` 返回菜单。
