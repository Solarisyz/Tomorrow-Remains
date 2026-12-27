# 架构与共享接口

## 模块职责

| 路径 | 已实现的职责 |
|---|---|
| `src/main.ts` | 初始化 Phaser、固定逻辑画布、窗口适配和 Arcade Physics |
| `src/scenes/` | `BootScene` 加载资源，`GameScene` 组装玩法对象，`UIScene` 管理界面和训练场快捷键 |
| `src/story/` | 章节台词、演出事件和说话人 |
| `src/core/` | 输入快照、共享类型、生命值、局内事件、资源键和音频播放 |
| `src/config/game.json` | 地图边界、出生点、速度、碰撞尺寸、生命值、挂点距离和音量 |
| `src/levels/` | 训练场、广场、庭院地图及边界和静态障碍 |
| `src/player/` | 共用角色移动、独立物理体、朝雾凛与结城紫苑的八向显示和持剑挂点 |
| `src/weapons/` | 独立长剑挂点、贴图变换与长剑动作数据 |
| `src/combat/` | 共享动作状态机、矩形命中检测、伤害结算、命中顿帧和特效 |
| `src/enemies/` | 训练木桩、日曜广场机器人、庭院与教学楼异种的行动、攻击和受击 |
| `src/ui/` | 血条、动作键、暂停遮罩和调试面板 |
| `src/assets/` | 由 Vite 打包的占位图像和音频 |
| `tests/` | Vitest 输入、受击和事件注销检查 |

## 玩家与战斗接口

共享数据定义在 [contracts.ts](../src/core/contracts.ts)。[GameScene.ts](../src/scenes/GameScene.ts)、`AcademyScene`、`SkyGardenScene` 和 `FloatingSchoolScene` 将每帧快照传给战斗控制器，随后应用移动和武器显示。

| 接口 | 约定 |
|---|---|
| `InputManager.sample(origin)` / `GameScene.inputSnapshot` | 每次玩法更新采样一次。包括单位移动向量、鼠标世界坐标、角色朝向和动作键状态。`aim` 取最近一次非零移动方向，初始向上。`pointerWorld` 为当前鼠标世界坐标，可选的 `actionPoints` 保存按键时的世界坐标。左键与 Q/E 使用玩家物理中心到鼠标世界坐标的单位向量，360° 连续瞄准，移动和待机只读 `aim`。训练营 J、鼠标离开画布或与原点重合时沿用移动朝向。逐次点击连击缓存方向，长按连击每段起手取当前指针 |
| `InputSnapshot.buttons` | `attack`、`weaponSpecial`、`dodge`、`skill1` 到 `skill3` 分别记录 `held`、`pressed`、`released`。主动技能对应 `Q`、`E`，庭院和广场 `R` 预留。训练营将 `R` 留给木桩重置，左键与 `J` 合并为攻击。各战斗场景均用空格或 `Shift` 闪避。两帧之间的一次短按可同时产生按下和松开 |
| `PlaceholderPlayer.position` / `body` | 位置取 Arcade 碰撞体中心。动作系统将它作为攻击原点，速度用 px/s |
| `WeaponMount.update(origin, aim, grip?, pose?)` | 长剑贴图的握柄对齐可选的手心世界坐标。未传入时从物理中心沿武器方向偏移配置距离。旋转由朝向与当前动作姿势共同决定，贴图默认朝世界 +X |
| `Damageable.takeDamage({ amount, sourceId })` | 接收正有限伤害，返回实际扣血、当次是否击败与剩余生命值。零血木桩保留碰撞，可用 `R` 重置 |
| `GameScene.targets` | 训练木桩数组。普攻近端允许接触木桩半径，其余边界按木桩中心 `position` 判断。静态碰撞体用于阻挡移动，瞬影突进可穿过木桩 |
| `GameScene.setPlayerHealth(health)` | 同步角色生命值快照到 HUD |

世界坐标以 px 表示，向右和向下为正方向。物理按 60 Hz 步进，场景时间和 `delta` 以 ms 表示。移动速度由物理积分；角色、武器和物理体可独立替换。

`BootScene` 预载角色 E 的待机图、跑步图、攻击图和闪避图。各战斗场景的 `PlaceholderPlayer` 根据移动输入选取八向帧，松键后保留最后有效朝向，创建或重开时朝上。[Facing](../src/player/Facing.ts) 将瞄准角映射到最近的八向人物帧，用于姿势和遮挡。剑柄跟随手心，突刺与突进在腰高对齐瞄准线。左右和斜下的上挑以 45° 举剑、水平落剑为基准，叠加实际瞄准角与人物帧方向的差值。两段交接时保持同一人物帧与握点。正面举剑时剑身保持在前层，剑尖向脸侧偏出，下劈时回正。其余方向的剑身沿起手方向。显示角度不影响判定方向。近战目标可提供 `meleeRadius`，判定近端允许身体边缘接触，远端和侧边仍取目标中心。木桩调试共用同一判定函数。朝上、左上、右上时长剑位于角色后层。[RunCycle](../src/player/RunCycle.ts) 按碰撞结算后的实际位移推进跑步循环，转向时延续步频。松键立即回到待机，持续顶墙时在短暂的物理步进间隔后停步。

[AttackPose](../src/player/AttackPose.ts) 根据当前段的前摇、生效和后摇时间选择全身帧和视觉位移。攻击帧优先于跑步帧，收招后恢复移动或待机，闪避取消时立即切换为闪避帧。跨步和起身仅改变显示位置，不移动物理体。日曜广场连续挥剑依次播放突刺、上挑、下劈，保留首关动作时长，伤害采用共用倍率。待机、移动或挥剑后摇时可闪避，清空连段和普攻剑光。已发出的月牙继续飞行。各战斗场景共用 [Dodge](../src/combat/Dodge.ts) 锁定方向和计算无敌时间。庭院、教学楼与广场的敌人在玩家无敌期间仍正常出招，命中不扣血，也不触发受伤保护。

训练营、空中庭院、教学楼和日曜广场在角色显示更新后读取 `PlaceholderPlayer.weaponGrip`，逐帧对齐剑柄。长剑由 `WeaponMount` 独立绘制，其他角色也可提供手心坐标，或使用默认偏移。伤害判定仍以物理中心为原点。美术规格及回退顺序见 [素材清单](assets.md)。

训练场在 `GameScene.preload` 单独加载结城紫苑的图集和头像。角色切换在待机或移动时更新 `PlaceholderPlayer.character`，复用现有物理体、动作状态、长剑与伤害结算。`GameScene` 在重开前保存当前角色，返回主菜单时恢复默认选角。章节场景使用 `PlaceholderPlayer` 的默认外观。紫苑共用训练技能、动作时序和伤害结算。突进复用紫苑的突刺帧，月牙剑气按紫苑的握点计算出刃位置。

## 三个场景的战斗与构筑

- [CombatController](../src/combat/CombatController.ts) 只使用场景传入的秒数。场景限制单次步长，失焦暂停并清空按键，按 `Esc` 恢复冻结的动作。重建场景时重新创建控制器。
- [动作表](../src/weapons/longswordAttacks.ts) 按连段排列，启动时校验。总时长、生效区间、连招窗口 `combo`、取消窗口 `cancel` 均以秒表示。三段均沿起手方向判定。上挑和下劈共用独立尺寸，近边与突刺对齐。`hitbox.length` 沿朝向，`width` 垂直于朝向，`centerOffset` 是玩家物理中心到矩形中心的前向距离，单位均为世界像素。各战斗场景共用长剑动作表的各段判定框，尺寸和位置由[长剑判定配置](../src/config/combat.ts)推导。日曜广场保留[独立的动作时长](../src/config/academy.ts)。武器可通过构造参数传入另一组动作。
- 待机时按攻击进入首段，起手锁定人物朝向。单槽缓存由当前段的动作时间判断过期，重复输入不延长有效期。窗口开启后消费一次，末段无下一段。每次换段清空命中集合并重新锁向。
- 各战斗场景从普攻前摇到后摇结束，不受移动键影响，自动沿本段锁定的 `combat.facing` 前进，按 `attackMoveSpeedMultiplier` 缩放当前移速。下一段切换到新的瞄准方向，收招恢复移动键方向。闪避取消立即切换到闪避速度。
- 闪避期间按 Arcade 实际物理步长推进动作计时。速度按物理步线性衰减，完整位移按平均速度倍率 `dodgeSpeedMultiplier` 计算，障碍和边界仍会阻挡移动。[DodgePose](../src/player/DodgePose.ts) 按锁定的位移方向与动作进度选帧，双臂后摆时隐藏长剑，结束后恢复持剑。
- 取消窗口内闪避优先于消费缓存。闪避清空连段，锁定移动方向或角色后方，期间不能再次闪避，但可缓存攻击或技能，在普通免伤段结束时接闪袭或施法。闪袭替代第一段，完美闪避提前接剑仍保留剩余保护。普攻取消前和技能后摇前可预输入，技能与闪避锁定按下时的朝向。受击硬直清除指令。`isInvulnerable` 供 HUD 和后续受伤逻辑读取。基础攻击、增伤、缓存时长和闪避参数见 [combat.ts](../src/config/combat.ts)。
- 庭院、教学楼、广场和天台先过滤无伤害的接触与受击保护，再调用 `CombatView.evadeContact`。闪避起手窗口内首次接触返回 `perfect`，免伤延长至闪避结束，生命与护盾不变。其余闪避无敌返回 `immune`。精准反击在格挡期内首次接触返回 `counter` 并排入反击，只有 `exposed` 进入伤害结算。窗口和顿帧时间见 [combatConfig.perfectDodge](../src/config/combat.ts)。
- [Dodge](../src/combat/Dodge.ts) 从接触时刻到动作结束计算 `perfectProgress`。双角色共用八向压身、腾起和落地节奏。[PerfectDodgeEffect](../src/combat/PerfectDodgeEffect.ts) 在来袭方向绘制闪光，按实际位移复用残影。[训练营练习](../src/combat/DodgePractice.ts) 按战斗时间收圈，使用同一判定，失败也不结算伤害。
- [AttackResolver](../src/combat/AttackResolver.ts) 在生效区间按玩家物理中心、锁定方向和目标中心判定，每段按目标 ID 去重。扣血统一经过下述伤害结算器。本轮未检测墙体遮挡。
- [CombatFeedback](../src/combat/CombatFeedback.ts) 根据控制器状态绘制独立于剑身角度的剑光。三个场景通过 [SwordTrail](../src/combat/SwordTrail.ts) 从剑尖绘制直线突刺剑气，完全伸展时尖端超出剑尖 30 个世界像素，伤害距离仍取动作配置。八个方向的上挑、下劈在武器更新后采样 `WeaponMount.tip` 世界坐标，沿剑尖轨迹绘制拖尾。下劈落地冲击环以当帧剑尖为中心。侧向与斜向共用轨迹平滑处理，命中后显示实际扣血与冲击效果。表现层不推进动作，调试面板只读取状态。
- [HitStop](../src/combat/HitStop.ts) 在完美闪避成功，或普攻、伤害技能命中敌人或训练木桩且实际扣血时触发。下一帧起按秒冻结物理、补间与战斗更新，保留输入，同帧多目标取最长时间。下劈顿帧更长，参数见[战斗配置](../src/config/combat.ts)。
- [EnemyRecoil](../src/enemies/EnemyRecoil.ts) 通过 `CombatTarget.knockback(origin, distance, stunSeconds)` 独立控制击退和硬直。突刺只覆盖移动速度，保留敌人的攻击进度，上挑不改变敌人状态，下劈原地打断并硬直。环月在命中时击退并硬直，连雷按单次施法和目标 ID 累计命中，第三击以零距离硬直实现麻痹。重力领域通过可选的 `CombatTarget.pull(center)` 牵引庭院异种和教学楼机器人，失衡持续检测领域内可见目标。训练木桩保持固定。
- [PlayerImpact](../src/combat/PlayerImpact.ts) 在庭院、教学楼、广场和天台的受伤结算通过后读取攻击者位置，按来向播放[受击动作](../src/player/HitReaction.ts)。只扣护盾时显示蓝色冲击。扣血时 `CombatController.stagger` 中断普攻、连招缓存、施法或闪避的非无敌阶段，已发射弹道、增益和冷却继续推进。角色沿远离攻击者的方向减速击退，来源重合时沿当前朝向的反方向退。击退按 Arcade Physics 的 `worldstep` 推进，碰墙截停，暂停冻结。击退先于硬直结束，角色屈膝后恢复输入，收势与待机、跑步衔接。距离和时长见[战斗配置](../src/config/combat.ts)，场景保留原受伤保护。
- [SkillPose](../src/player/SkillPose.ts) 从施法时间计算显示方向和握剑帧。回旋斩转身不会改写输入朝向。超载即时生效，举剑可被下一动作打断。[SkillEffects](../src/combat/SkillEffects.ts) 按实际位移记录突进残影，按剑尖采样绘制回旋刀光，按增益剩余时间绘制红色粒子。月牙剑气以起手时的精确瞄准方向为横斩轴。[CrescentEffect](../src/combat/CrescentEffect.ts) 在出刃帧记录剑尖世界坐标，沿锁定方向绘制月牙。出刃时调整身体重心，使剑尖对准腰高处的投射轴。绘制与伤害共用 [CrescentShape](../src/skills/CrescentShape.ts) 的展开比例和内外弧，按目标中心检测前后两帧间主刃扫过的区域，光晕和尾迹不造成伤害。判定从角色物理中心扫至剑尖的地面投影，再按配置速度前进到总射程，沿途检查障碍，同一道剑气对每个目标最多结算一次。
- [DebugPanel](../src/ui/DebugPanel.ts) 读取控制器的 `rangeAttack`、`attackPhase` 和锁定方向，以玩家物理中心为原点画出判定范围。木桩近端接触与中心覆盖提示复用 `inAttack`，不会触发伤害。待机预览首段，闪避隐藏普攻范围。训练营在创建时调用 `SkillController.enableRangeDebug()`，每次战斗更新记录 `damageAreas` 和命中去重前的目标覆盖名单。调试界面在 `POST_STEP` 读取当帧所有范围，包括已消失投射物的最后一段。月牙轮廓复用 `crescentSpan`，金线为剑气高度投影，绿线为地面实际判定。暂停时保留当前帧。

### 属性、技能与交易

- [共鸣配置](../src/config/resonance.ts) 统一定义开局技能归属、阶位、联动条件与倍率。`RunState.choose` 校验当前奖励的报价，提交一次后更新版本，交易、换栏和刷新不再发放共鸣。常驻攻速采用独立来源覆盖，重开不会叠加。
- [ResonanceEffects](../src/combat/ResonanceEffects.ts) 属于单次战斗，管理引星、回生计时和命中去重。普攻以攻击实例去重，`ExpeditionCombat` 注入敌人判别，排除庭院可破坏物。震波与回斩交给 `SkillZones` 处理，飞星复用月牙轨迹与地形判定。自然冷却、回路与回闪共用 `recharge`，保留双闪跨层回充的余量。
- [BuildPanel](../src/ui/BuildPanel.ts) 的试招入口让当前场景休眠，将普通数据快照交给 [TrainingRun](../src/upgrades/TrainingRun.ts)。退出时唤醒原场景。训练调试与出勤共用 [BuildSheet](../src/ui/BuildSheet.ts)，仅训练实例允许改动。[TrainingMeter](../src/combat/TrainingMeter.ts) 按实际扣血统计，固定五秒滚动窗口含命中顿帧，暂停时停止计时。`TrainingRun.roll` 仅供训练伤害结算使用，支持实战随机、固定序列、仅必暴与全暴击。按 `R` 清空动作、缓存、临时效果、弹道和延迟判定，并重置固定序列，保留上轮总伤害和峰值。

- [PlayerStats](../src/player/PlayerStats.ts) 按来源汇总常驻、限时修正并生成只读属性。每段普攻起手锁定攻速，伤害按命中时的属性计算。最大生命调整和治疗由 [Health](../src/core/Health.ts) 应用。
- [DamageResolver](../src/combat/DamageResolver.ts) 按出招实例、段和目标去重。先计算固定伤害与攻击倍率，再应用分类增伤、暴击、防御、最终减伤，取整后先扣盾再扣血。场景发布 `combat:hit`，载荷为该模块的 `Hit`，含暴击、吸收量、实际扣血与击杀标记。棱镜卫士正面举盾减伤时附带 `guarded`，独立于数值盾吸收量 `absorbed`。结算器在扣血前复制目标坐标，作为通知回调第二个参数传给场景，避免致命伤销毁碰撞体后丢失命中位置。木桩的 `target:damaged` 保留调试记录，命中声音由 `CombatView.confirmHit` 统一触发。
- [HitEffects](../src/combat/HitEffects.ts) 按每次实际命中的类型与段数绘制白色火花、上挑刀光、下劈地面冲击和碎片。下劈按出招实例只震屏一次。暴击金光与放大数字、蓝色盾波和击杀消散可叠加。群攻按目标独立计时，复用飘字对象。玩家护盾部分吸收时同时显示蓝色波纹和扣血动作。
- [SkillController](../src/skills/SkillController.ts) 接收按下沿和锁定方向，推进技能、冷却与弹道。闪避在可取消窗口优先。技能与商品参数见 [build.ts](../src/config/build.ts)。[CombatView](../src/combat/CombatView.ts) 共用角色、长剑与技能特效，并把状态传给 [CombatHud](../src/ui/CombatHud.ts)。
- [Skyline](../src/ui/Skyline.ts) 提供标牌、按键、暂停票面和漫画速度线。速度线使用场景更新的毫秒差，随图形销毁解绑，战斗补间暂停时仍能播完。交互子对象和父容器都固定在屏幕坐标。
- [hudState](../src/ui/hudState.ts) 读取技能快照、动作状态和商店可购买状态。双技能按槽显示剩余秒数与回充进度。闪避条显示动作进度和可用状态，不另设计时器。共鸣区只读取路线和阶位，联动在战斗层结算，不显示联动结果。
- [SkillZones](../src/skills/SkillZones.ts) 在战斗更新中处理定点伤害和易伤。反击与破盾在防御结算后排入下一次更新。落雷和脉冲按独立实例结算，残影斩使用同一实例的独立段。月爆只由原剑气直接命中触发。超载剑气只由普攻进入生效期触发。[ZoneEffects](../src/combat/ZoneEffects.ts) 读取落点和作用半径。训练营的判定图共用命中检测结果。
- [RunState](../src/upgrades/RunState.ts) 管理属性、生命、技能、共鸣阶位、金币和报价。`Equipped.level` 为 1～3，`mutation` 为可选的 `a` 或 `b`。满级且未突变的装备 ID 进入本轮候选即代表突变卡，确认必须携带分支。升级芯片只允许选择未满级的装备。双闪的剩余次数与冷却随栏位一起移动，切图恢复两次。整备交易按局、轮次、阶段和版本校验，确认前不扣款。清场时清空冷却并缓存 `RunState.rewards`。确认卡片后一次性应用效果、清空候选并进入下一战或 Boss 阶段。只有休息站通过 `openRestShop` 打开商店。关店时 `closeShop` 保存当前阶段的库存、技能候选和售罄记录，恢复开店前的阶段，奖励进度不变。日曜广场以同场重战验证继承，第四轮返回菜单。训练营另建独立实例。
- [BuildPanel](../src/ui/BuildPanel.ts) 处理开局、奖励、换装、属性和商店。[Shop](../src/ui/Shop.ts) 根据当轮库存绘制商品卡，回调通过当前面板与报价校验。整备时冻结战斗。只有同一控件上的按下与松开才会确认，避免清场长按触发奖励。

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

## 第一关

`BootScene` 预载资源并启动 `MenuScene`。菜单分别进入 `AcademyScene` 和训练场 `GameScene`。第一关与训练场各自创建输入管理器、角色、长剑挂点和物理世界，使用现有 `InputSnapshot`、`WeaponMount.update`、`Health` 与 `Damageable` 约定。

| 模块 | 职责 |
|---|---|
| [academy.ts](../src/config/academy.ts) | 广场边界、出生位置、波次和战斗数值。距离用 px，速度用 px/s，计时用 ms |
| [AcademyScene.ts](../src/scenes/AcademyScene.ts) | 组装场景，推进出生预警、战斗、清场与失败状态，并向 HUD 推送波次和剩余敌人数 |
| [AcademyRobot.ts](../src/enemies/AcademyRobot.ts) | 追击、预警、攻击及恢复。橙色圆形和紫色线形预警对应各自的命中范围 |
| [AcademySlash.ts](../src/levels/AcademySlash.ts) | 将广场毫秒配置转换为共享控制器所用的秒制动作表，保留长按连段 |
| [AcademyHud.ts](../src/ui/AcademyHud.ts) | 波次、目标、暂停与失败。战斗状态由 CombatHud 显示，奖励由 BuildPanel 展示 |

场景暂停时冻结物理、战斗计时与补间，清空玩家输入。波次结束时清空物理敌人组，当前场景复用组碰撞器。场景关闭时注销输入监听，Phaser 释放剩余场景对象、补间及碰撞器。第一关和训练场的 `T` 均重建当前玩法现场，`M` 返回菜单。

## 第一章序幕与空中庭院

`BootScene` 预载资源后启动 `MenuScene`。选择「播放第一章序幕」会进入 [StoryScene.ts](../src/scenes/StoryScene.ts)。[chapterOne.ts](../src/story/chapterOne.ts) 定义背景、全景题字、台词、通讯开启和场景出口。[StoryDialogue.ts](../src/ui/StoryDialogue.ts) 根据台词类型控制姓名栏并添加字幕标点。剧情场景用场景时间逐字显示，确认键或左键先补全当前台词，下一次才推进。自动换景、全景停留与通讯终端亮起期间暂停接收推进输入。章节数据和字幕约定见 [游戏台本编写规则](游戏台本编写规则.md)。

[StoryAudio.ts](../src/story/StoryAudio.ts) 在进入序幕时预载音轨。背景事件触发开场空气声和校园铃声，日常音乐按场景时钟延后进入。序幕结束时音乐淡出，场景关闭时释放声音实例和推进输入监听。

[CombatCues](../src/combat/CombatCues.ts) 在 `CombatView` 每帧绘制时读取动作时钟、技能生效点与超载剩余时间。挥空只播放出招声，命中按实际扣血、格挡与暴击分别处理。完美闪避在确认接触的当帧追加专属提示音。训练营以木桩声替代敌人受击声。群攻接触声和暴击提示分别限频。启动时由 `preloadAssets` 预载 [WAV 音效](assets.md#战斗音效)，键名为 `combat-` 加文件名主干。每个战斗视图用独立的 `AudioManager` 管理短音效，暂停和场景退出时清理，背景音乐仍由各场景管理。

[音量控件](../src/ui/masterVolume.ts) 分别在本地存储中保存 `tomorrow-remains.music-volume` 和 `tomorrow-remains.effects-volume`。缺失的设置沿用旧值 `tomorrow-remains.master-volume`，均缺失时默认 100%。

[AudioMix](../src/core/AudioMix.ts) 对当前和后续声音应用分组音量。庭院、教学楼、天台和序幕配乐归入 `music`，战斗、环境、铃声和通讯提示归入 `effects`。创建声音后先调用 `attach` 注册，再播放。场景补间修改 `fader(sound).volume`，写入 Phaser 时乘以分组音量，静音时仍保留淡入淡出和通讯降音进度。声音销毁时自动解除注册。

序幕结束事件通过 `fromPrologue` 直接启动 [SkyGardenScene.ts](../src/scenes/SkyGardenScene.ts)。东侧入口保持单屏，南侧步道延伸至画布边缘。庭院以场景补间沿步道移动玩家物理体，同步跑步和持剑帧。停步后，透明的 `StoryScene` 叠加庭院入场台词。演出期间庭院暂停物理和战斗时钟，对话淡出后开放免费初始选技，选定后清空输入、恢复操控并开始首波预警。主菜单直接出勤时沿用免费初选。空中庭院的异种与可破坏障碍都提供 `CombatTarget`。

| 模块 | 职责 |
|---|---|
| [skyGarden.ts](../src/config/skyGarden.ts) | 三张地图的地砖、障碍、入口、出口、波次以及战斗参数。距离用 px，速度用 px/s，动作计时用 ms |
| [SkyGardenMap.ts](../src/levels/SkyGardenMap.ts) | 以同一份网格绘制平台和泳池、布置 Arcade 静态碰撞。障碍破坏时同步清除外观和碰撞，将该格恢复为地砖并使追击距离缓存失效 |
| [GardenNavigation.ts](../src/levels/GardenNavigation.ts) | 按玩家所在格建立共享距离场。直接追击受阻时，检查距离更短的邻格及身体通行宽度。漫游和归位使用独立路线，绕过障碍并尽量跳过多余的拐点 |
| [SkyGardenScene.ts](../src/scenes/SkyGardenScene.ts) | 组装地图、敌群、孢子和战斗控制器。保留最后一波死亡演出，再展示混合奖励卡 |
| [GardenAwareness.ts](../src/enemies/GardenAwareness.ts) | 以敌群为单位判断玩家距离和视线。发现玩家后用较大的追击维持距离和短暂宽限，脱离后结束追击 |
| [GardenIdleMotion.ts](../src/enemies/GardenIdleMotion.ts) | 按怪种和个体随机选择停留、水平往返和短程漫游。选择可达位置，转身前后短暂停顿。被引出出生区域的异种在离战后走回出生点 |
| [GardenMonster.ts](../src/enemies/GardenMonster.ts) | 待机、追击、蓄力、出招、后摇和死亡。浮游体弹撞、晶爪兽冲刺、鸣铃花扇射在蓄力开始时锁定路径。首段击退保留出招，硬直中止当前攻击，致死当帧撤去预警与碰撞 |
| [gardenMonsterSteering.ts](../src/enemies/gardenMonsterSteering.ts) | 合成追击、退步和异种间的让位。等待出招时也能主动散开，同点时按固定顺序给碰到的异种相反的让位方向 |
| [GardenAttackCadence.ts](../src/enemies/GardenAttackCadence.ts) | 分别为同群的起手和预计出手留出间隔。场景优先更新最久未起手的异种，减少前排反复抢占时机 |
| [gardenAttackPath.ts](../src/levels/gardenAttackPath.ts) | 按身体半宽或孢子半径截停攻击路径，预警和出招使用同一条路径。生效时扫过各更新间已走的路段，并用地图视线阻止隔墙判定 |
| [GardenSporeVolleys.ts](../src/enemies/GardenSporeVolleys.ts) | 管理已射出的孢子。每轮最多结算一次，已射出的孢子在施放者死亡后仍可飞行，清场或结算时收回 |
| [ExpeditionHud.ts](../src/ui/ExpeditionHud.ts) | 空中庭院和教学楼共用的区域、波次、目标提示及弹窗。短字幕沿用章节数据，按台词类型呈现姓名签及正文 |

[ExpeditionRun](../src/upgrades/ExpeditionRun.ts) 扩展 `RunState`，记录本局起点。共鸣卡由 `previewResonance` 统一预览与结算，正式出勤升两阶，封顶Ⅳ。地图编号用于加载地形，`run.stage` 标识强化进度。东侧入口、悬空花廊、失重观测露台、断裂走廊和晶化实验区依次调用 `clear(1…5)`。失重教室清场后直接开放出口。确认卡片时由 `choose` 核销当前奖励，第五次强化后进入 `boss` 阶段，完成稳定区通讯即可前往天台。死亡、重开和返回菜单会终止旧出勤，重新出勤创建独立实例。

[ExpeditionCombat](../src/combat/ExpeditionCombat.ts) 在每张地图创建共享战斗控制器、结算器和表现层。场景提供可见目标、地形阻挡和敌人识别。伤害通过 `DamageResolver` 与 `run.receiveDamage` 结算，生命值只写入 `run.hp`，护盾完全吸收时不会受伤硬直。`run.shieldRemaining` 按战斗时间倒计时，到期直接清空护盾。碎晶分支仅在时限内被攻击耗尽护盾且角色存活时追加伤害。按攻击和技能锁定方向，已脱离角色的月牙继续检测命中。顿帧期间不采样输入，暂停期间物理、补间和战斗时钟同时冻结。

普攻与技能使用地图通行数据。障碍破坏后，寻路与技能阻挡都读取新地砖。异种与孢子将伤害量、来源 ID 和命中方向所需的世界坐标交给出勤伤害结算。首段推开异种后，已锁定的攻击方向继续保留，预警和剩余冲刺路径从新位置按地形截停。棱镜卫士举盾时，正面命中减伤并抵抗击退与硬直。场景退出时，异种物理体随场景释放，击退监听随之注销。

`CombatView` 通过 `CombatFeedback` 同步角色和剑身，`BuildPanel` 负责初始技能、混合奖励卡和商店。

[WaypointMarker](../src/ui/WaypointMarker.ts) 为庭院和教学楼绘制同一套场景内标记，使用蓝色箭头、绿色十字和紫色信号区分传送、休息和通讯。场景控制传送箭头的显示与转场时机，角色进入开放锚点的范围即触发转场。

镜头随角色平滑移动，输入层通过主镜头换算鼠标世界坐标，HUD 和弹窗固定在视口。暂停时冻结物理、战斗计时、镜头与补间，清空玩家输入。场景关闭时注销输入监听，Phaser 释放场景对象、补间及碰撞器。空中庭院的 `T` 从第一张地图重新出勤，训练营的 `T` 重开训练。两处均可用 `M` 返回主菜单。

异种攻击按[空中庭院配置](../src/config/skyGarden.ts)推进，时间用毫秒，距离用世界像素，速度用世界像素/秒。弹撞和冲刺每次至多产生一次命中请求，孢子按整轮去重。命中请求统一由场景处理闪避无敌、受击保护和玩家扣血。同群间隔按蓄力和预计出手分别计算，浮游体与鸣铃花另有跨群的同类间隔。

晶爪兽由 [ShardfangMotion](../src/enemies/ShardfangMotion.ts) 按实际移动距离推进四足步相，按朝向投影关节。蓄力时转向锁定向量，飞扑进度沿用截断后的路径长度和冲刺速度，落地后按后摇时间缓冲。每只晶爪兽单独持有动作贴图，在精灵销毁时释放。动作不改变碰撞体和伤害判定。

其余异种待机移动和追击都按 Arcade Physics 结算后的身体中心位移选取四向立绘。静止和微小位移保留最近朝向，斜向边界留出缓冲以减少来回切帧。异种起手时根据锁定向量选取朝向，出招与后摇沿用该方向。发生斜向攻击时，四向贴图使用较接近的方向，预警、位移和判定沿同一个完整锁定向量。每种异种各方向共用显示比例，独立注册锚点以对齐身体下沿。

空中庭院按需加载普通战斗曲。每张地图的第一波敌人出现时开始循环，波次间持续播放，区域清场或出勤失败时淡出。音乐随关卡暂停和恢复，并由 [AudioManager.ts](../src/core/AudioManager.ts) 在关卡关闭时释放。

## 悬浮教学楼

[FloatingSchoolScene.ts](../src/scenes/FloatingSchoolScene.ts) 接收前一区域传入的 `ExpeditionRun`。教学楼入口和稳定区使用同一套 `BuildPanel` 与金币交易规则。教学楼入口首次关店后播放 `schoolArrival`，返回前坪时开放正门锚点。稳定区按 `F` 触发 `stableNode` 通讯，返回后开放东北楼梯前的锚点。两处关店后均可保留库存重新进入。`StoryScene` 在通讯结束时交回同一份 `RunState`、音乐与通讯前的角色位置。

[floatingSchool.ts](../src/config/floatingSchool.ts) 定义单屏图片、地面边界、静态障碍、交互点和异种编组。[FloatingSchoolMap.ts](../src/levels/FloatingSchoolMap.ts) 按设计画布像素配置 Arcade 边界与碰撞。[SchoolTerrain.ts](../src/levels/SchoolTerrain.ts) 从同一组碰撞矩形生成可绕行的拐点，供寻路、视线及攻程截停使用。

[SchoolEncounter.ts](../src/enemies/SchoolEncounter.ts) 管理教学楼出生预警、存活计数和波次，复用庭院的敌群警戒、错峰与命中结算。两个大场景通过 [GardenBattlefield.ts](../src/levels/GardenBattlefield.ts) 向敌人提供寻路和攻击路径。棱镜卫士使用同一异种状态机，独立配置举盾减伤、锁向盾击和后摇。玩家攻击来源由出勤场景传入，沿用现有伤害请求。

地图图像按进入的地图加载。教学楼通过 `CombatController` 和 `CombatView` 接入技能、属性和受击结算。休息站和通讯使用原有按键范围，传送使用独立的踏入范围。断裂走廊与晶化实验区确认奖励后自动开放出口。失重教室清场后开放出口。实验区同时加载闭合底图和裂隙图层，入场只显示传送台。确认奖励后，裂隙图层与单一 `goal` 锚点在 400 毫秒内同步淡入。走到锚点上，画面淡出并沿 `next` 进入稳定区，同时传递本局状态和配乐。暂停、强化和商店冻结战斗时钟和 Arcade Physics，剧情期间角色效果计时保持暂停。场景关闭时注销键鼠监听，由 Phaser 释放场景碰撞器及特效。

[SchoolMusic.ts](../src/core/SchoolMusic.ts) 管理一轮教学楼调查的音乐实例和相对增益。教学楼入口、三张战斗地图、稳定区和通讯在转场时交接同一个实例，保留播放位置。通讯提示期间的短暂降音按音效实际时长计算。音乐跟随教学楼暂停和继续，出勤失败后淡出，重开或返回主菜单时释放。增益以战斗音量为基准，并受背景音乐滑块控制。

登顶时淡出教学楼配乐并启动 [RooftopIntroScene.ts](../src/scenes/RooftopIntroScene.ts)。演出按需加载四张关键帧，使用[章节数据](../src/story/chapterOne.ts)的毫秒时序切换画面。自然播放结束和跳过共用仰视展翼镜头，题字定格后直接进入 [RooftopBattleScene](../src/scenes/RooftopBattleScene.ts)。演出场景关闭时释放环境声并注销输入监听。

### 天台战

- 登顶时的 `RunState` 留作重试起点，`startBossAttempt()` 复制战斗属性来源、共鸣、技能突变、剩余计时、技能槽、生命、护盾和金币，每次挑战独立结算。场景退出时销毁战斗音乐、输入监听和动态贴图。
- [SkyRay](../src/enemies/SkyRay.ts) 管理招式、计时和受击。躯干采样点共用一个目标 ID，普攻与技能沿用 `DamageResolver` 去重。光柱期间撤下受击目标。震退调用 `CombatController.stagger(aim, true)` 打断动作，由场景沿地面半径推开玩家，不产生扣血事件。普通受击走 A 的精准反击、完美闪避与伤害结算。
- [Rooftop](../src/levels/Rooftop.ts) 在圆形地面与俯视图之间换算坐标，内圈屏障、护栏、攻击预警与潮汐判定共用投影。[SkyRayView](../src/enemies/SkyRayView.ts) 按招式进度绘制动作，不参与结算。时间使用秒，距离使用设计像素，角度使用弧度。
- [SkyRayMotion](../src/enemies/SkyRayMotion.ts) 在招式切换时保留上一姿态，按动作时间插值。原画和翼尖轨迹共用同一套关节位置。[SkyRayEffects](../src/enemies/SkyRayEffects.ts) 从招式参数读取扫击扇区、掠击半径和扇射方向。地面预警位于投影下方，空中刃光位于本体和玩家之间。暂停和顿帧期间沿用上次绘制结果。
- 战斗中、暂停时或失败后允许重试，胜利后只允许返回主菜单。胜利时暂停物理和战斗更新。[RooftopDefeat](../src/scenes/RooftopDefeat.ts) 读取最后一帧的本体和动态纹理，按毫秒播放定格和消散，白场时将原始登顶快照传给 `StoryScene` 的 `rooftopEnding` 段落。
- [RooftopEpilogue](../src/scenes/RooftopEpilogue.ts) 负责近景、证件和章节题字。`StoryScene` 复用原有字幕、通讯和输入，跳过后拦截未结束的演出回调。退出时释放动态纹理、声音和按键监听。
