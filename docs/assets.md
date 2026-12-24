# V0.1 素材清单

运行时素材入口为 [assets.ts](../src/core/assets.ts)。

## 角色 E 参考包

下列文件来自用户提供的 `E_handoff.zip`，用于角色美术交接。提示词将角色描述为原创，包内未注明作者、署名方式或可发布许可。参考包存放在 Vite 的运行时资源目录之外。

| 文件 | 内容 |
|---|---|
| [01_E.png](../art/reference/character-e/01_E.png) | 1254 × 1254，RGB，主图为斜前视角，附背面动作小图，供核对脸、发型、服装与主配色 |
| [02_views.png](../art/reference/character-e/02_views.png) | 1536 × 1024，RGB，服装结构参考 |
| [03_poses.png](../art/reference/character-e/03_poses.png) | 1536 × 1024，RGB，姿势和镜头参考 |
| [Prompts.md](../art/reference/character-e/Prompts.md) | 包内原始交接说明，与单独提供的提示词内容一致 |

## 角色 E 运行时帧

训练营和日曜广场共用八向待机图与跑步图。替换素材后重启 Vite 或重新构建。

| 项目 | 规格 |
|---|---|
| 路径和资源键 | [idle-8.png](../src/assets/characters/e/idle-8.png)，`character-e-idle-8` |
| 图像 | 2048 × 1024 RGBA PNG，四列两行，每格 512 × 512 px |
| 帧序 | 从左到右先读上行再读下行。右、右下、下、左下、左、左上、上、右上 |
| 脚底支点 | 每格 `(256, 462)`，游戏内对齐阴影中心 |
| 游戏显示 | 画布显示为 116 × 116 px，可见人物约 96 px 高 |
| 长剑挂点 | 待机、跑步帧取右手，坐标与朝向映射见 [CharacterEHands.ts](../src/player/CharacterEHands.ts)；攻击帧取 [AttackPose.ts](../src/player/AttackPose.ts) 的逐帧合握点 |

八向图由 OpenAI 内置图像生成工具依据已确认的右下待机帧和原角色参考包生成。各方向独立绘制，导出时等比缩放并对齐脚底。左下帧的斜挎包位置仍与部分朝向有差异。参考包的发布许可及署名要求待核实，投递前按占位素材处理。

[跑步图](../src/assets/characters/e/run.png) 使用资源键 `character-e-run`，由 OpenAI 内置图像生成工具参考八向待机图绘制，选取跨步、支撑和蹬地姿势，逐帧对齐后导出。图像为 1536 × 1280 RGBA PNG，每格 256 × 256 px，脚底支点为 `(128, 224)`。每行六帧，依次对应右、右下、下、上、右上。左侧三个方向镜像对应行，斜挎包和服饰细节随之翻边。

朝右待机取自然下垂的右手，朝右跑步六帧取后摆的右拳。跑步第 0 行由朝右原图和朝左镜像图共用，因此只覆盖朝右的挂点，朝左镜像及其它方向沿用原握点。

跑步图缺失时沿用八向待机帧。八向待机图缺失时回退到 [idle.png](../src/assets/characters/e/idle.png) 单帧，并随角色朝向镜像。两种待机图都缺失时使用 `trainee`。

[攻击图](../src/assets/characters/e/attack.png) 使用资源键 `character-e-attack`，由 OpenAI 内置图像生成工具参考角色 E 跑步图生成。1374 × 1145 透明 PNG，五行方向与跑步图相同，六列依次为拧身、前伸、低蹲、上挑、举剑、下劈。现在仅用于侧面及斜向。裁切范围、脚底与握点见 [AttackPose.ts](../src/player/AttackPose.ts)。左向镜像显示，斜挎包随之翻边。沿用参考包的占位状态，投递前核对许可及署名。

[闪避图](../src/assets/characters/e/dodge.png) 使用资源键 `character-e-dodge`。由 OpenAI 内置图像生成工具参考项目提供的 [角色 E 低身冲刺姿势](../art/reference/character-e/03_poses_parry.png) 生成。1122 × 1402 透明 PNG，五行方向与跑步图相同，四列依次为下蹲、前冲、腾步和落地。裁切和脚底位置见 [DodgePose.ts](../src/player/DodgePose.ts)。左向镜像时挎包随之翻边。参考素材许可与署名待核实，投递前按占位处理。

[正背面攻击图](../src/assets/characters/e/vertical-attack.png) 使用资源键 `character-e-vertical-attack`，由 OpenAI 内置图像生成工具参考上述攻击图生成。1774 × 887 透明 PNG，第一行面向下，第二行面向上。每行六个姿势，握点与裁切见 [AttackPose.ts](../src/player/AttackPose.ts)。沿用原参考包的占位状态，投递前核对许可和署名。

## 通用长剑

[科技长剑](../src/assets/weapons/arc-sword.png) 由 OpenAI 内置图像生成工具原创绘制，使用银白刃面、青色能量槽和黑色握柄。108 × 40 RGBA PNG，剑尖朝 +X，沿用资源键 `training-sword`。通用挂点以握柄中心为原点，尺寸与旋转见 [WeaponMount.ts](../src/weapons/WeaponMount.ts)。投递前核对生成素材许可。

## 训练场占位素材

训练营剑光、下劈冲击环与飘字由项目内 [CombatFeedback](../src/combat/CombatFeedback.ts) 使用 Phaser Graphics 和 Text 实时绘制，复用现有角色、剑和木桩，无新增外部素材。

下列占位资源由项目代码或程序生成。

| 路径 | 规格和生成方式 | 替换约定 |
|---|---|---|
| `src/assets/trainee.png` | 64 × 64，透明底程序绘制角色 | 图像中心配合角色模块的偏移，碰撞尺寸独立配置 |
| `src/assets/training-sword.png` | 72 × 24，早期程序绘制的占位长剑 | 已由通用科技长剑替换 |
| `src/assets/training-dummy.png` | 56 × 64，透明底程序绘制木桩 | 图像中心配合木桩模块的偏移 |
| `src/assets/wood-hit.wav` | 22,050 Hz，16-bit 单声道合成音效 | 木桩实际扣血时播放，音量独立配置 |
| `src/levels/TrainingRoom.ts` | Phaser Graphics 生成地面、标记和障碍贴图，重开时复用 | 可替换地面与障碍美术，碰撞仍读取 JSON 配置 |

## 日曜广场

| 路径或资源键 | 规格和生成方式 |
|---|---|
| [academy-plaza.png](../src/assets/levels/academy-plaza.png)，`academy-plaza` | 1672 × 941 PNG。OpenAI 内置图像生成工具原创绘制，以用户附图作为学园氛围参考。菜单和关卡共享底图 |
| `academy-scout`、`academy-sentry` | 64 × 64 程序化贴图，由 [AcademyRobot.ts](../src/enemies/AcademyRobot.ts) 绘制，场景启动时缓存 |

底图提示词要求原创 16:9 俯视学园广场，浅蓝瓷砖、细青色八边形地标、象牙白科研楼、蓝色玻璃、外围花坛与樱花树、下沿金色入口。明亮晨光、手绘动画风，中央战斗区域留空。生成图暂作为 Demo 美术，投递发布前核对许可与署名。
