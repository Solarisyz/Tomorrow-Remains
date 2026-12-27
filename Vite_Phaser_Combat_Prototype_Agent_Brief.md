# Vite + Phaser 浏览器动作肉鸽 Demo：第一轮战斗原型 Agent 任务书

-   阶段：Combat Prototype V1.0
-   平台：桌面浏览器（Chrome / Edge 优先）
-   技术栈：Vite + TypeScript + Phaser 3（以项目实际版本为准）
-   类型：俯视角 2D 动作肉鸽
-   范围：一个玩家角色、一把长剑、三段普攻、Input Buffer、Dodge
    Cancel、训练假人、调试 HUD。
-   数值为原型初值，必须可配置。

------------------------------------------------------------------------

## 0. 给 Agent 的总指令

你是一名熟悉 Vite、TypeScript、Phaser 3
和浏览器游戏开发的客户端工程师。请在当前项目中实现本任务书规定的战斗原型。

**项目已经决定使用 Vite + Phaser 开发浏览器游戏，不再使用 Godot。**
禁止创建 `.tscn`、`.gd`、Godot Resource 或其他 Godot
专属文件；不得建议迁回 Godot。

### 工作原则

1.  先检查项目，再修改。检查 `package.json`、锁文件、Vite/TS
    配置、Phaser 版本、目录、现有 Scene、脚本、资源和测试命令。
2.  优先扩展现有结构，不得无理由重建项目、覆盖已有文件或升级依赖。
3.  若项目为空壳，创建最小可运行的 Vite + TypeScript + Phaser 项目。
4.  使用 TypeScript，除非现有项目明确使用 JavaScript。
5.  使用 Phaser Scene、Game Objects、Input、Arcade Physics
    等能力；但攻击扇形检测应由独立几何逻辑负责，不要依赖物理 overlap
    回调承担全部战斗规则。
6.  战斗规则、角色控制、视觉表现、UI 和配置应职责分离。
7.  战斗参数集中配置，不得散落硬编码。
8.  每个阶段完成后运行开发服务器、生产构建和相关测试。
9.  不得声称未实际运行的测试通过；最终报告区分已实现、已验证、未验证。
10. 不引入大型第三方框架或无关功能。
11. 如现有结构与任务书冲突，先说明差异并提出最小改造方案。
12. 本阶段是 Phaser 2D 游戏，不实现 3D 场景或 2.5D 渲染。

### 本轮不做

-   不做完整 Roguelike 强化、局外成长、随机房间。
-   不做武器附魔、旋风斩技能。
-   不做敌人 AI、Boss、复杂寻路。
-   不做联机、账号、云存档或后端。
-   不制作正式美术；使用程序化绘制和占位动画。
-   不擅自扩展超出验收范围的功能。

------------------------------------------------------------------------

## 1. 目标与验收标准

制作一个可在浏览器完整操作的俯视角战斗测试场景。玩家可以：

-   WASD / 方向键移动。
-   鼠标控制角色战斗朝向。
-   鼠标左键或 J 连续输入普通攻击，依次执行横斩、上挑斩、重劈。
-   使用 Input Buffer 提前输入下一段。
-   在指定时间窗口使用 Dodge Cancel。
-   闪避取消后清空攻击缓存，连招段数重置为第一段。
-   闪避期间攻击不缓存，闪避结束后不自动出招。
-   攻击训练假人并造成伤害。
-   通过 Debug HUD 观察状态、段数、攻击时间、缓存、闪避状态和假人 HP。

验收： - \[ \] 安装依赖成功。 - \[ \] `npm run dev` 正常启动。 - \[ \]
浏览器成功加载 Phaser 场景。 - \[ \] `npm run build` 成功。 - \[ \]
玩家移动、边界碰撞、鼠标朝向正确。 - \[ \]
三段攻击顺序正确，不跳段、不重复触发。 - \[ \] 无输入时连招结束并回到
Idle。 - \[ \] 有效缓存衔接下一段，过期缓存不触发。 - \[ \]
闪避只在取消窗口内打断攻击。 - \[ \] 闪避取消清缓存并重置连招。 - \[ \]
闪避期间按攻击不会延迟出招。 - \[ \]
攻击只在有效时间内命中，同一次攻击对同一目标只造成一次伤害。 - \[ \]
攻击参数可独立调整。 - \[ \] 浏览器缩放后瞄准坐标和 HUD 正常。 - \[ \]
控制台无持续报错。

------------------------------------------------------------------------

## 2. 技术架构

### 2.1 技术栈与实现约定

  层         方案
  ---------- --------------------------------------------------------
  构建       Vite
  语言       TypeScript
  游戏框架   Phaser 3
  物理       Arcade Physics，用于玩家移动、墙体和基础碰撞
  攻击检测   自定义扇形几何检测，可结合 Arcade Physics 获取候选目标
  动画       Phaser Animation、Tween、Graphics 或占位 Sprite
  UI         Phaser Game Objects；DOM Overlay 仅在必要时使用
  单元测试   沿用项目现有测试；纯逻辑可使用 Vitest
  浏览器     Chrome / Edge 桌面版优先

第一轮不需要 Matter.js。不要把所有战斗判定塞进物理碰撞回调。

### 2.2 建议目录

先检查项目，按现有结构调整，不要机械照搬：

``` text
src/
├── main.ts
├── game/
│   ├── config.ts
│   ├── scenes/
│   │   ├── BootScene.ts
│   │   ├── PreloadScene.ts
│   │   └── CombatTestScene.ts
│   ├── entities/
│   │   ├── Player.ts
│   │   └── TrainingDummy.ts
│   ├── combat/
│   │   ├── CombatController.ts
│   │   ├── AttackData.ts
│   │   ├── AttackResolver.ts
│   │   └── CombatTypes.ts
│   ├── input/PlayerInput.ts
│   ├── systems/CombatFeedback.ts
│   └── ui/
│       ├── GameHUD.ts
│       └── DebugHUD.ts
└── styles/main.css
tests/
├── combat/
└── geometry/
```

职责： - `CombatTestScene`：场景组装与协调。 -
`Player`：位置、移动、朝向和视觉节点。 -
`PlayerInput`：将键鼠输入转换为输入意图。 -
`CombatController`：状态机、攻击计时、缓存、连招和闪避。 -
`AttackData`：动作数据与参数校验。 -
`AttackResolver`：扇形几何检测和目标命中。 -
`TrainingDummy`：HP、受伤接口、受击反馈、重置。 - `GameHUD` /
`DebugHUD`：正式信息与调试信息分离。

避免 Scene、Player、CombatController
之间形成大量循环依赖；使用明确方法或 Phaser EventEmitter 通信。

### 2.3 Phaser 游戏配置与坐标

-   使用 `Phaser.AUTO`。
-   设置明确的逻辑画布尺寸，例如 1280×720；若项目已有规范则沿用。
-   使用 `Phaser.Scale.FIT` 或经过验证的等效方案，保持逻辑世界坐标稳定。
-   处理窗口 resize，保证画布、HUD、输入坐标一致。
-   鼠标瞄准使用 Phaser Pointer 的世界坐标转换结果，不得混用 DOM
    页面坐标和 Phaser 世界坐标。
-   第一版使用固定摄像机；若使用摄像机滚动，必须验证指针世界坐标正确。
-   X/Y 为屏幕平面坐标；`facingDirection` 是角色战斗朝向单位向量。
-   鼠标瞄准决定战斗朝向，移动方向不得覆盖鼠标朝向。
-   移动向量必须归一化，避免斜向速度更快。

------------------------------------------------------------------------

## 3. 输入映射

  操作        默认输入        规则
  ----------- --------------- --------------
  移动        WASD / 方向键   持续输入
  普通攻击    鼠标左键 / J    单次按下事件
  闪避        Space / Shift   单次按下事件
  Debug HUD   F3              显示/隐藏
  重置假人    R               单次按下
  重启场景    F5              可选

要求： - 键盘持续状态和单次按下沿分开处理，可使用 Phaser JustDown
或等效机制。 - 鼠标攻击使用 Pointer down 事件，不可把 `pointer.isDown`
当作每帧攻击请求。 - 浏览器失焦时清除残留按键状态。 -
游戏画布交互时避免方向键滚动页面或右键菜单干扰，但不要全局破坏网页默认行为。 -
Scene shutdown 时移除自定义 DOM/window 监听，防止重启后重复注册。

------------------------------------------------------------------------

## 4. 长剑 Moveset 数据

### 4.1 通用参数

  参数                                   初始值
  -------------- ------------------------------
  基础攻击力                                100
  输入缓存时长                          0.25 秒
  最大连招段数                                3
  闪避总时长                            0.45 秒
  闪避无敌时间                          0.25 秒
  闪避速度                基础移动速度的 2.5 倍
  攻击方向         攻击开始时锁定的鼠标瞄准方向

距离使用统一的 Phaser world units。若无既定单位，约定 100 world units =
1 设计米；因此 1.8m 对应 180 world units。全项目不得混用米、CSS 像素和
Phaser 世界单位。

### 4.2 第一段：横斩

  参数                             数值
  -------------- ----------------------
  ID               `slash_1_horizontal`
  总时长                          0.48s
  前摇                            0.12s
  攻击判定                  0.12--0.25s
  后摇                            0.23s
  伤害倍率                          1.0
  攻击角度                         110°
  攻击距离                         1.8m
  连招窗口                  0.28--0.48s
  闪避取消窗口              0.25--0.48s

### 4.3 第二段：上挑斩

  参数                         数值
  -------------- ------------------
  ID               `slash_2_rising`
  总时长                      0.62s
  前摇                        0.17s
  攻击判定              0.17--0.33s
  后摇                        0.29s
  伤害倍率                     1.25
  攻击角度                     100°
  攻击距离                     2.0m
  连招窗口              0.39--0.62s
  闪避取消窗口          0.35--0.62s

### 4.4 第三段：重劈

  参数                        数值
  -------------- -----------------
  ID               `slash_3_heavy`
  总时长                     0.82s
  前摇                       0.28s
  攻击判定             0.28--0.46s
  后摇                       0.36s
  伤害倍率                     1.8
  攻击角度                     90°
  攻击距离                    2.2m
  连招窗口                      无
  闪避取消窗口         0.55--0.82s

时间约束：

``` text
startupTime = activeStart
activeDuration = activeEnd - activeStart
recoveryTime = totalDuration - activeEnd
0 <= activeStart < activeEnd <= totalDuration
0 <= comboWindowStart <= comboWindowEnd <= totalDuration
0 <= dodgeCancelStart <= dodgeCancelEnd <= totalDuration
```

第三段没有连招窗口。连招窗口和闪避取消窗口必须独立配置。

------------------------------------------------------------------------

## 5. 核心战斗规则

### 5.1 状态机

``` ts
type CombatState = 'idle' | 'attacking' | 'dodging';
```

``` text
IDLE
  └── attack → ATTACK_1

ATTACK_1
  ├── 有效缓存 + 连招窗口 → ATTACK_2
  ├── 取消窗口内闪避 → DODGE
  └── 动作结束且无有效缓存 → IDLE

ATTACK_2
  ├── 有效缓存 + 连招窗口 → ATTACK_3
  ├── 取消窗口内闪避 → DODGE
  └── 动作结束且无有效缓存 → IDLE

ATTACK_3
  ├── 取消窗口内闪避 → DODGE
  └── 动作结束 → IDLE

DODGE
  └── 闪避结束 → IDLE
```

状态机是战斗状态唯一权威来源。Tween、动画回调和视觉脚本不得自行改变战斗状态。

### 5.2 Input Buffer

单槽缓存即可，不需要队列：

``` ts
attackBuffered: boolean;
bufferExpiresAt: number;
```

规则： - Idle 按攻击：直接启动第一段。 - Attacking
按攻击：缓存槽为空时记录一次请求，过期时间 = 当前战斗时间 + 0.25s。 -
缓存已有请求时，重复输入不叠加次数。 -
当前攻击进入连招窗口时，若缓存仍有效，消费缓存并启动下一段。 -
缓存过期则清空。 - 一次缓存最多触发一次下一段。 - Dodge
状态下攻击不缓存。 - 缓存有效期与连招窗口必须独立判断。

示例：第一段开始后 0.20s 输入攻击，缓存可持续至动作开始后
0.45s；第一段连招窗口从 0.28s
开始，因此可以衔接第二段。若缓存先于窗口过期，则不衔接。

使用 Phaser `update(time, delta)` 或统一战斗时钟推进计时，不要用多个
`setTimeout` 管理攻击窗口。Phaser 的 delta
通常为毫秒，进入战斗逻辑前统一转换为秒。浏览器标签页后台节流时，应有暂停/恢复策略。

### 5.3 连招规则

-   第一段只能接第二段，第二段只能接第三段。
-   第三段不能继续衔接。
-   启动下一段时动作计时归零。
-   不允许一帧内连续启动多段攻击。
-   没有有效缓存时动作结束回到 Idle。
-   不支持按住攻击键自动连招，必须产生新的按下事件。

### 5.4 Dodge Cancel

-   只有达到当前动作 `dodgeCancelStart` 后，闪避输入才有效。
-   闪避优先级高于缓存消费。
-   闪避成功立即中断攻击。
-   清空攻击缓存和过期时间。
-   连招段数重置为第一段。
-   进入 0.45s Dodge 状态。
-   Dodge 期间攻击不缓存。
-   Dodge 期间不能再次启动闪避。
-   同一帧同时收到攻击和闪避，且处于允许取消窗口时，闪避优先。

### 5.5 闪避方向和无敌时间

-   总时长 0.45s，无敌时间为开始后的前 0.25s。
-   有移动输入时沿移动方向闪避。
-   没有移动输入时沿当前瞄准方向的反方向闪避；如原项目已有规则则沿用并说明。
-   位移必须更新 Phaser 世界中的玩家位置/速度。
-   暴露 `isInvulnerable` 状态供未来敌人攻击系统使用。
-   本轮无敌时间只验证状态与 HUD，不虚构敌人伤害测试。

------------------------------------------------------------------------

## 6. 攻击判定与伤害

### 6.1 扇形判定

攻击有效窗口内检测可受伤目标： -
原点：玩家中心或武器根节点，统一配置。 - 中心方向：攻击开始时锁定的
`facingDirection`。 - 半径：该段 `attackRange`。 - 总角度：该段
`attackAngle`。 - 目标必须实现 `takeDamage(amount)`
或属于明确的可受伤集合。 - 每次攻击维护独立 `hitTargets`
集合，同一攻击对同一目标最多命中一次。

参考几何判断：

``` ts
const toTarget = target.position.clone().subtract(attackOrigin);
const distance = toTarget.length();

if (distance > 0.001 && distance <= attackRange) {
  const directionToTarget = toTarget.normalize();
  const dot = Phaser.Math.Clamp(facingDirection.dot(directionToTarget), -1, 1);
  const angle = Math.acos(dot);
  const hit = angle <= Phaser.Math.DegToRad(attackAngle / 2);
}
```

实现要求： - 处理目标与攻击原点重合，避免归一化零向量。 - 只在
activeStart 到 activeEnd 之间检测。 - 每帧检测可以接受，但必须用
hitTargets 去重。 - 不要对所有 GameObject 无差别检测。 -
第一轮可暂不实现墙体遮挡，但最终报告必须说明。 -
攻击判定方向第一版建议在攻击开始时锁定，不要持续追随鼠标。

### 6.2 伤害接口与公式

``` ts
export interface Damageable {
  readonly id: string;
  takeDamage(amount: number, source?: string): void;
}
```

``` text
damage = baseAttack * damageMultiplier * (1 + bonusDamage)
```

初始 `baseAttack = 100`、`bonusDamage = 0`：

  攻击             伤害
  -------------- ------
  横斩 1.0x         100
  上挑斩 1.25x      125
  重劈 1.8x         180
  完整连招          405

本轮不实现暴击、护甲、元素伤害、硬直和击退。

------------------------------------------------------------------------

## 7. AttackData 配置

使用普通 TypeScript 配置对象，不要把参数写死在 CombatController 中：

``` ts
export interface AttackData {
  id: string;
  displayName: string;
  totalDuration: number;
  activeStart: number;
  activeEnd: number;
  comboWindowStart?: number;
  comboWindowEnd?: number;
  dodgeCancelStart: number;
  dodgeCancelEnd: number;
  damageMultiplier: number;
  attackRange: number;
  attackAngle: number;
}
```

建议单独建立 `longswordAttacks.ts`。配置值如下：

``` ts
export const LONGSWORD_ATTACKS: AttackData[] = [
  {
    id: 'slash_1_horizontal',
    displayName: 'Horizontal Slash',
    totalDuration: 0.48,
    activeStart: 0.12,
    activeEnd: 0.25,
    comboWindowStart: 0.28,
    comboWindowEnd: 0.48,
    dodgeCancelStart: 0.25,
    dodgeCancelEnd: 0.48,
    damageMultiplier: 1.0,
    attackRange: 180,
    attackAngle: 110,
  },
  {
    id: 'slash_2_rising',
    displayName: 'Rising Slash',
    totalDuration: 0.62,
    activeStart: 0.17,
    activeEnd: 0.33,
    comboWindowStart: 0.39,
    comboWindowEnd: 0.62,
    dodgeCancelStart: 0.35,
    dodgeCancelEnd: 0.62,
    damageMultiplier: 1.25,
    attackRange: 200,
    attackAngle: 100,
  },
  {
    id: 'slash_3_heavy',
    displayName: 'Heavy Slash',
    totalDuration: 0.82,
    activeStart: 0.28,
    activeEnd: 0.46,
    dodgeCancelStart: 0.55,
    dodgeCancelEnd: 0.82,
    damageMultiplier: 1.8,
    attackRange: 220,
    attackAngle: 90,
  },
];
```

以上假设 100 world units = 1
设计米；若项目单位规范不同，统一换算。启动时校验总时长、判定窗口、连招窗口、取消窗口、倍率、距离和角度，错误配置必须输出明确错误。

------------------------------------------------------------------------

## 8. 占位角色与视觉反馈

没有正式美术资源，使用 Phaser Graphics、Container、RenderTexture
或程序化绘制。

### 玩家

-   绘制头部、躯干、披风/衣摆、手臂和武器轮廓。
-   不要只用一个单色圆点代表角色。
-   鼠标控制视觉/战斗朝向。
-   待机和移动可用 Tween、缩放、上下浮动或简易肢体摆动表现。

### 三段攻击

-   横斩：快速横向挥砍弧线。
-   上挑斩：向上挥砍弧线。
-   重劈：大幅度挥砍，配更明显冲击效果。
-   使用 Tween、Graphics 或占位 Sprite。
-   动画仅负责表现，攻击判定仍由 AttackData 时间控制。

### 闪避

-   快速位移。
-   短暂残影或透明度变化。
-   无敌时间可用轻微闪烁提示。
-   视觉效果不能改变真实状态时长。

### 命中

-   假人短暂闪白/变色。
-   显示伤害数字或 Last Damage。
-   第三段可加冲击圆环或粒子占位。
-   可加轻微、可配置的摄像机震动。
-   特效不得改变攻击范围或造成额外伤害。

------------------------------------------------------------------------

## 9. 训练场景与假人

创建小型竞技场： - 深色地面或简单地砖。 - 场地边界和少量障碍。 -
玩家出生点、一个训练假人、HUD。 - 第一轮固定摄像机即可。

训练假人： - 初始 HP 1000。 - 实现 `takeDamage(amount)`。 -
受击时闪白/变色。 - 显示 HP。 - HP 归零后自动恢复，或按 R 重置。 -
不移动、不攻击、不使用 AI。

若使用 Arcade Physics： - 玩家使用动态 Body。 - 墙体/边界使用静态
Body。 - 明确 collision category / group。 - 不要让 overlap
回调与自定义扇形判定重复造成伤害。

------------------------------------------------------------------------

## 10. HUD 与调试信息

Debug HUD 至少显示：

``` text
Combat State: IDLE / ATTACKING / DODGING
Combo Index: 0 / 1 / 2 / 3
Current Attack: -
Attack Time: 0.00
Buffer: EMPTY / BUFFERED (remaining)
Dodge Cancel: AVAILABLE / LOCKED
Invulnerable: TRUE / FALSE
Dummy HP: 900 / 1000
Last Damage: 100
Last Hit: Horizontal
```

-   正式 HUD 与 Debug HUD 分离。
-   正式 HUD 只需显示必要生命值和操作提示。
-   Debug HUD 通过 F3 显示/隐藏。
-   优先使用 Phaser Game Objects，保证缩放一致。
-   若使用 DOM Overlay，必须处理 resize 和坐标映射。
-   复用 Text 对象更新内容，不要每帧销毁重建。

------------------------------------------------------------------------

## 11. 浏览器特有要求

-   处理 Phaser Scale Manager 和窗口 resize。
-   页面不应因游戏画布产生意外滚动条。
-   浏览器标签页隐藏/失焦时暂停或冻结战斗逻辑；恢复时不得因大 delta
    导致瞬间结束攻击/闪避。
-   对 delta 设置合理上限或在恢复焦点时重置时间基准。
-   不使用不受控 `setInterval` / `setTimeout` 管理战斗状态。
-   Scene shutdown 时清理自定义事件监听。
-   静态资源使用 Vite 兼容路径：放在 `public`
    或通过模块导入，不得使用浏览器不可访问的本地文件系统路径。
-   验证开发与生产环境的资源路径。
-   不得将密钥或服务端凭证写入前端代码。

------------------------------------------------------------------------

## 12. CombatController 状态字段与方法建议

至少管理：

``` ts
combatState: CombatState;
currentComboIndex: number;
currentAttack: AttackData | null;
attackElapsed: number;
attackBuffered: boolean;
bufferExpiresAt: number;
dodgeElapsed: number;
isInvulnerable: boolean;
currentAttackHitTargets: Set<string>;
```

建议方法： - `startAttack(comboIndex)` - `updateAttack(deltaSeconds)` -
`tryConsumeAttackBuffer()` - `tryStartDodge()` - `startDodge()` -
`finishAttack()` - `finishDodge()` - `clearAttackBuffer()` -
`resetCombo()` - `resolveActiveAttack()`

约束： - Phaser `delta` 通常是毫秒，进入战斗逻辑前统一转换为秒。 -
只能有一个地方推进战斗计时。 - 不要在 `_update` 和 Controller
内重复累计同一计时器。 - 状态切换必须清理相关临时数据。 -
场景暂停、恢复、重启时正确处理缓存和状态。 - 闪避取消优先于缓存消费。 -
处理大 delta，避免一帧跨越多个窗口触发错误连招。

------------------------------------------------------------------------

## 13. 分阶段执行计划

### Phase 0：项目检查（只读）

1.  检查 package.json、锁文件、Vite、TypeScript、Phaser 版本。
2.  检查入口文件、Scene、Player、输入、战斗代码和资源。
3.  检查 dev/build/test 命令。
4.  判断可复用结构。
5.  输出新增/修改文件清单、冲突和实施计划。

交付：项目摘要、技术方案、风险清单。本阶段不得修改文件。

### Phase 1：浏览器游戏骨架

1.  确保 Vite 可启动。
2.  创建/整理 Phaser Game 和 Scene 注册。
3.  建立逻辑画布尺寸与缩放策略。
4.  创建竞技场、边界、训练假人占位和 HUD。
5.  验证 dev server 与生产构建。

验收：浏览器能稳定加载，窗口缩放不破坏布局。

### Phase 2：玩家移动与鼠标朝向

1.  创建 Player。
2.  实现 WASD/方向键移动和向量归一化。
3.  实现场景边界碰撞。
4.  实现鼠标世界坐标朝向。
5.  处理失焦与重新聚焦。

验收：移动、碰撞、瞄准正确，缩放后鼠标坐标不偏移。

### Phase 3：攻击数据与单段攻击

1.  创建 AttackData 类型和长剑配置。
2.  创建 AttackResolver 扇形检测。
3.  先接入横斩。
4.  实现攻击时间轴和有效判定窗口。
5.  实现单次攻击命中集合。
6.  假人扣血并显示受击反馈。

验收：第一段时间、范围、角度和伤害正确。

### Phase 4：三段连招与 Input Buffer

1.  接入第二、第三段。
2.  实现状态机和连招段数。
3.  实现单槽缓存。
4.  独立判断缓存有效期和连招窗口。
5.  验证长按攻击不会无限连招。

验收：连招顺序稳定，无跳段、重复触发或缓存残留。

### Phase 5：闪避与 Dodge Cancel

1.  实现 Dodge 状态和位移。
2.  实现 0.45s 总时长和 0.25s 无敌标记。
3.  实现各段取消窗口。
4.  取消时中断攻击、清缓存、重置连招。
5.  闪避期间攻击不缓存。
6.  验证同帧攻击/闪避优先级。

验收：闪避规则符合设计。

### Phase 6：视觉反馈、回归测试与交付

1.  完成三段占位攻击表现。
2.  完成闪避残影/透明度反馈。
3.  完成命中闪光和重劈冲击反馈。
4.  完成 F3 Debug HUD。
5.  执行战斗和浏览器测试。
6.  执行生产构建。
7.  更新 README 和操作说明。

验收：浏览器中可以完整试玩第一轮战斗原型。

------------------------------------------------------------------------

## 14. 必须执行的测试用例

  编号   操作                           预期结果
  ------ ------------------------------ --------------------------
  T01    启动 Vite                      游戏正常加载
  T02    运行生产构建                   build 成功
  T03    Idle 按攻击                    启动第一段
  T04    第一段无后续输入               结束回 Idle
  T05    第一段窗口前输入且缓存仍有效   进入第二段
  T06    缓存先于连招窗口过期           不进入第二段
  T07    第一段窗口内输入               进入第二段
  T08    第二段有效输入                 进入第三段
  T09    第三段再按攻击                 不产生第四段
  T10    持续按住攻击                   不自动无限连招
  T11    第一段取消窗口前闪避           不取消攻击
  T12    第一段取消窗口内闪避           进入 Dodge
  T13    第二段取消窗口内闪避           进入 Dodge
  T14    第三段取消窗口内闪避           进入 Dodge
  T15    闪避取消后检查段数             重置为第一段
  T16    闪避取消后检查缓存             缓存为空
  T17    闪避期间按攻击                 不缓存，不自动出招
  T18    闪避结束后重新攻击             从第一段开始
  T19    一次攻击持续覆盖假人           只造成一次伤害
  T20    有效窗口结束后仍重叠           不再造成本次攻击伤害
  T21    鼠标瞄准假人                   攻击方向一致
  T22    改变浏览器尺寸                 瞄准与 HUD 正常
  T23    切换标签页再回来               无计时跳跃/异常位移
  T24    多轮攻击与闪避                 无状态卡死和缓存残留
  T25    F3                             Debug HUD 显示/隐藏
  T26    R                              假人 HP 恢复到 1000
  T27    刷新浏览器                     场景正常重建，无重复监听

纯逻辑测试可自动化；浏览器输入、缩放和视觉反馈需真实浏览器验证。若项目已有
Playwright 等端到端工具可沿用，不要为本轮强行引入重型测试系统。

------------------------------------------------------------------------

## 15. 代码质量要求

-   不要每帧创建/销毁大量 GameObject。
-   不要每帧重建 HUD 文本。
-   不要每帧加载资源。
-   不要用多个 Timer 管理同一攻击动作。
-   不要让攻击逻辑依赖 Tween 完成回调。
-   不要把所有逻辑塞进 Scene。
-   不要混用 DOM 坐标与 Phaser 世界坐标。
-   不要在 Scene 重启后重复注册事件。
-   对自定义事件监听器在 Scene shutdown 时清理。
-   保持 TypeScript 类型明确，避免大面积 `any`。
-   不为单假人原型过度优化，但结构应可扩展到多个敌人和武器动作。

------------------------------------------------------------------------

## 16. 最终交付内容

Agent 完成后必须提供：

1.  项目改动摘要：新增/修改文件及职责。
2.  启动方式：安装依赖、开发服务器、生产构建命令。
3.  操作说明：移动、攻击、闪避、Debug HUD、假人重置。
4.  架构说明：Scene、Player、CombatController、AttackResolver、AttackData
    职责。
5.  战斗规则说明：状态机、Input Buffer、连招窗口、Dodge Cancel。
6.  参数位置：如何调整动作时长、伤害、角度、范围、缓存和取消窗口。
7.  测试结果：逐项列出第 14 节测试通过/失败/未测试。
8.  浏览器兼容性：实际验证的浏览器和缩放情况。
9.  已知问题。
10. 后续 3～5 项建议，不要擅自开始下一轮。

无法实际启动浏览器或运行测试时，必须明确说明，不得声称测试通过。

------------------------------------------------------------------------

## 17. 给 Agent 的启动提示词

> 请先检查当前 Vite + Phaser 项目的
> package.json、锁文件、Vite/TypeScript 配置、Phaser
> 版本、目录结构、入口文件、Scene、输入系统和测试配置。**暂时不要修改任何文件。**
>
> 根据《Vite + Phaser 浏览器动作肉鸽 Demo：第一轮战斗原型 Agent
> 任务书》，输出： 1. 当前项目结构与技术版本； 2.
> 准备复用、修改和新增的文件清单； 3.
> 战斗状态机、AttackData、扇形判定和输入系统的实现计划； 4.
> 浏览器坐标、缩放、失焦恢复方面的风险； 5. Phase 1～6
> 的计划与验收方式。
>
> 等待我确认后再修改。每个阶段完成后运行开发服务器、生产构建和相关测试，再汇报改动及验证结果。不要一次性完成全部阶段。不得引入
> Godot 文件、依赖或实现方案。

确认后按 Phase 1 → Phase 6 执行，每个阶段必须经过验收。
