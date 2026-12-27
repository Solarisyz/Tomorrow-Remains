# V0.1 素材清单

运行时素材入口为 [assets.ts](../src/core/assets.ts)。

## 晴空航线界面

[界面图集](../src/assets/ui/skyline.png) 为 1254 × 1254 的透明 PNG。由 OpenAI 内置 ImageGen 生成，提示要求为四行四列的日系学园动作游戏图标，蓝白描边、赛璐璐高光，物品独立居中，无文字。当前用于 Demo，发布前核对许可和署名。

| 行 | 从左至右 |
|---|---|
| 1 | 瞬影突进、回旋斩、月牙剑气、超载模式 |
| 2 | 能量护盾、重力领域、精准反击、雷霆落刃 |
| 3 | 小型修复剂、大型修复剂、攻击模块、生命模块 |
| 4 | 冷却模块、升级芯片、技能抽取券、金币 |

[Skyline.ts](../src/ui/Skyline.ts) 在启动时将图集等分为 16 帧并缩采样，运行时复用[朝雾凛立绘](../art/reference/character%20portrait/cp01.png)制作头像与漫画切入。主菜单复用[庭院背景](../art/reference/background/04-garden.png)。立绘和背景沿用原素材的许可状态。纸鹤、航线标牌、条码和速度线由 Phaser 绘制。

## 角色 E 参考包

下列文件来自用户提供的 `E_handoff.zip`，用于角色美术交接。提示词将角色描述为原创，包内未注明作者、署名方式或可发布许可。参考包存放在 Vite 的运行时资源目录之外。

| 文件 | 内容 |
|---|---|
| [01_E.png](../art/reference/character-e/01_E.png) | 1254 × 1254，RGB，主图为斜前视角，附背面动作小图，供核对脸、发型、服装与主配色 |
| [02_views.png](../art/reference/character-e/02_views.png) | 1536 × 1024，RGB，服装结构参考 |
| [03_poses.png](../art/reference/character-e/03_poses.png) | 1536 × 1024，RGB，姿势和镜头参考 |
| [Prompts.md](../art/reference/character-e/Prompts.md) | 包内原始交接说明，与单独提供的提示词内容一致 |

## 角色 E 运行时帧

训练营、空中庭院和日曜广场原型共用八向待机图与跑步图。替换素材后重启 Vite 或重新构建。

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

[瞬影突进图](../src/assets/characters/e/dash.png) 使用资源键 `character-e-dash`，来自用户上传的 `1.png`，435 × 248 透明 PNG。两帧分别为双手收剑和送剑，左向镜像，裁切与手心坐标见 [PlaceholderPlayer.ts](../src/player/PlaceholderPlayer.ts)。原作者与投递许可待核对，暂作占位。其余方向、回旋斩和超载起手复用角色 E 攻击图。

[受击图](../src/assets/characters/e/hurt.png) 使用资源键 `character-e-hurt`，由 OpenAI 内置图像工具参考用户提供的 `pose_02.png` 生成。971 × 1619 透明 PNG，五行分别为正面、右前、右侧、右后、背面，三列为受击、后仰与屈膝恢复。镜像、支点与手心坐标见 [HitReaction.ts](../src/player/HitReaction.ts)。参考图作者、许可与署名待确认，投递前按占位素材核对。

## 结城紫苑训练场素材

角色外形来自用户提供的[角色 02 原画](../art/reference/character%20portrait/cp02.png)。五张图集由 OpenAI 内置 ImageGen 参考原画和凛的对应动作生成，逐帧裁切、等比缩放并对齐脚下投影中心。头像从原画裁切。素材在训练场首次进入时加载，原画与衍生素材的发布许可和署名待核对，投递前按占位素材处理。[生成提示](../art/reference/character-shion/Prompts.md)

| 素材 | 资源键 | RGBA PNG 规格与帧序 |
|---|---|---|
| [头像](../src/assets/characters/shion/portrait.png) | `shion-training-portrait` | 112 × 128，训练 HUD 胸像 |
| [八向待机](../src/assets/characters/shion/idle-8.png) | `shion-idle-8` | 2048 × 1024，每格 512 × 512，右、右下、下、左下、左、左上、上、右上 |
| [跑步](../src/assets/characters/shion/run.png) | `shion-run` | 1536 × 1280，每行六帧，右、右下、下、上、右上 |
| [侧向与斜向三连击](../src/assets/characters/shion/attack.png) | `shion-attack` | 1536 × 768，每行六个姿势，右、右下、右上 |
| [正背面三连击](../src/assets/characters/shion/vertical-attack.png) | `shion-vertical-attack` | 1536 × 512，面向下、面向上各六个姿势 |
| [低身闪避](../src/assets/characters/shion/dodge.png) | `shion-dodge` | 1024 × 1280，每行四帧，右、右下、下、上、右上 |

待机帧支点为 `(256, 462)`。跑步、攻击与闪避每格为 256 × 256，支点为 `(128, 224)`，左侧三个方向镜像播放。游戏中的帧显示为 116 × 116 世界像素，待机可见人物约 96 像素高。长剑与剑光沿用通用资源，待机、跑步和攻击各帧的握点见 [ShionFrames.ts](../src/player/ShionFrames.ts)。闪避期间隐藏长剑。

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

## 雷霆落刃特效

[ThunderEffect.ts](../src/combat/ThunderEffect.ts) 使用 Phaser Graphics 实时绘制。根目录用户提供的 `lighting1.gif` 用于参考落雷和地面电纹，`lighting2.gif` 用于参考天罚中心的光柱、火花和余辉。两份 GIF 的作者和许可未确认，仅供视觉参考，游戏不加载或打包其帧。

## 战斗音效

[战斗音效目录](../src/assets/audio/combat/)中的 15 个 WAV 由根目录用户提供的四段 MP3 剪辑制作。保留原文件，解码后混合为 44,100 Hz、16-bit 单声道，裁剪前导静音、调整音高与包络并分层混音。低频冲击和金属泛音由程序合成。原声作者、发布许可及署名要求未确认，当前仅作内部试玩占位，公开投递前需核实或替换。

| 运行时文件名（省略 .wav） | 来源与处理 |
|---|---|
| `thrust`、`rise`、`slam` | 《突刺》《挥剑》分层，分别突出短促刺入、上扬变速和低频下劈 |
| `dash`、`spin`、`dodge` | 《突刺》《挥剑》变速、错位叠加，闪避低通处理 |
| `perfect-dodge` | 《挥剑》反向吸气与正向掠过声叠加《增益buff》短片段，加入程序合成的短促低频和高频金属泛音 |
| `wave` | 《突刺》《挥剑》《增益buff》叠加延迟尾音 |
| `boost`、`boost-end` | 《增益buff》《突刺》剪辑，结束声反向变速 |
| `impact`、`crush` | 从《怪物受击》的强起音处截取，叠加短促滤波噪声、金属泛音和低频冲击。普通命中缩短尾音，下劈另混入《挥剑》并加重低频 |
| `hurt` | 《怪物受击》低通处理，叠加《挥剑》和合成低频冲击 |
| `guard`、`critical` | 格挡使用《怪物受击》，暴击使用《挥剑》《增益buff》，两者分别混入不同的合成金属泛音 |

## 日曜广场

| 路径或资源键 | 规格和生成方式 |
|---|---|
| [academy-plaza.png](../src/assets/levels/academy-plaza.png)，`academy-plaza` | 1672 × 941 PNG。OpenAI 内置图像生成工具原创绘制，以用户附图作为学园氛围参考。菜单和关卡共享底图 |
| `academy-scout`、`academy-sentry` | 64 × 64 程序化贴图，由 [AcademyRobot.ts](../src/enemies/AcademyRobot.ts) 绘制，场景启动时缓存 |

底图提示词要求原创 16:9 俯视学园广场，浅蓝瓷砖、细青色八边形地标、象牙白科研楼、蓝色玻璃、外围花坛与樱花树、下沿金色入口。明亮晨光、手绘动画风，中央战斗区域留空。生成图暂作为 Demo 美术，投递发布前核对许可与署名。

## 空中庭院

| 文件或资源键 | 规格和来源 |
|---|---|
| [garden-sky.png](../src/assets/levels/garden-sky.png)，`garden-sky` | 1672 × 941，OpenAI 内置图像生成工具参考用户提供的[空中庭院背景](../art/reference/background/04-garden.png)绘制。提示要求从斜俯视呈现下方晴海市、蓝色海岸、云和日光，留出关卡平台叠绘空间 |
| [空中庭院背景](../art/reference/background/04-garden.png)，`garden-view` | 1672 × 941，用户提供的背景参考，用于主菜单 |
| [garden-drifter-views.png](../src/assets/levels/garden-drifter-views.png)，`garden-drifter-views` | 浮游体四向用图，来自 [m1 三视图](../art/reference/monsters/m1)，原生侧面朝右 |
| [garden-shardfang-views.png](../src/assets/levels/garden-shardfang-views.png)，`garden-shardfang-views` | 晶爪兽原四向图集，保留资源键。战斗中由 [ShardfangArt](../src/enemies/ShardfangArt.ts) 绘制，Codex 参照下列 m2 三视图用 Canvas 路径重绘躯干、四肢、镰甲、额晶、尾巴和悬浮背晶，无新增第三方素材 |
| [garden-bellflower-views.png](../src/assets/levels/garden-bellflower-views.png)，`garden-bellflower-views` | 鸣铃花四向用图，来自 [m3 三视图](../art/reference/monsters/m3)，原生侧面朝左 |
| `m02` 晶甲兽参考三视图（[正面](../art/reference/monsters/m2/Shardfang_B2_Front.png)、[侧面](../art/reference/monsters/m2/Shardfang_B2_Side.png)、[背面](../art/reference/monsters/m2/Shardfang_B2_Back.png)） | 正背面 1254 × 1254，侧面 1536 × 1024，RGB PNG。OpenAI 内置图像工具依据用户确认的 A1 概念绘制，统一低伏四足、楔形头部、分片肩甲、镂空晶核和两片悬浮背晶 |
| [garden-monsters.png](../src/assets/levels/garden-monsters.png) | 初版正面立绘图集，保留作素材档案 |
| [garden-fixtures.png](../src/assets/levels/garden-fixtures.png)，`garden-fixtures` | 1536 × 1024 RGBA，OpenAI 内置图像工具参考同一背景的校园物件与透视。提示要求生成俯视、透明底的两种花坛、长椅、售货机、晶簇花坛与观测台 |
| [SkyGardenMap.ts](../src/levels/SkyGardenMap.ts) | Phaser Graphics 按网格绘制平台、泳池、玻璃护栏与悬浮地砖，从校园设施图集中选用花台、自助售货机和晶体簇 |
| [sky-garden-combat.mp3](../src/assets/audio/battle/sky-garden-combat.mp3)，`sky-garden-combat` | 32 秒、48 kHz 立体声。OpenAI Sound 为本作生成的普通战斗音乐，修整电平与循环接点后转码，空中庭院三张地图共用。作为 Demo 占位音轨，发布许可和署名要求待核实 |

三张游戏图集均为 1536 × 1024 RGBA PNG，由 OpenAI 内置 ImageGen 基于本地三视图提取。生成提示要求保留各参考的轮廓、姿势、细节、配色和比例，将正面、侧面、背面从左到右分列，移除背景、投影与装饰。Phaser 在启动时为图集预采样，减少战斗尺寸下的细边闪烁，再按[裁切与支点表](../src/core/assets.ts)注册三帧，运行时镜像侧面。初版怪物原画及庭院参考由用户放入仓库。作者、可发布许可和署名要求待核实，当前以 Demo 素材使用。

## 悬浮教学楼

四张场景图由 OpenAI 内置图像工具生成，参考[日曜广场](../src/assets/levels/academy-plaza.png)和[空中庭院背景](../art/reference/background/04-garden.png)的绘制风格与校舍材质。原图为 1672 × 941 RGB PNG，运行时适配至 1280 × 720。按 Demo 占位素材管理，投递前核对发布许可与署名。

| 文件 | 用途 |
| --- | --- |
| [floating-school-entrance.png](../src/assets/levels/floating-school-entrance.png) | 教学楼前坪、休息站和入楼前的通讯背景 |
| [floating-school-corridor.png](../src/assets/levels/floating-school-corridor.png) | 断裂走廊、西翼至东翼的南侧通路 |
| [floating-school-classroom.png](../src/assets/levels/floating-school-classroom.png) | 漂浮的教室陈设和窗外倒悬的晴海市 |
| [floating-school-lab-closed.png](../src/assets/levels/floating-school-lab-closed.png) | 1672 × 941 PNG，入场底图。OpenAI 内置 ImageGen 在下列裂隙画面上保留传送台，补绘裂隙处的窗墙及地面 |
| [floating-school-lab-teleporter.png](../src/assets/levels/floating-school-lab-teleporter.png) | 1672 × 941 PNG，实验区确认奖励后与传送锚点同步淡入的裂隙图层。OpenAI 内置 ImageGen 基于[实验区底图](../src/assets/levels/floating-school-lab.png)局部编辑，将传送台移至裂隙正前方 |
| [school-prism-guard-views.png](../src/assets/levels/school-prism-guard-views.png) | 2172 × 724 RGBA PNG，棱镜卫士正面、朝左侧面与背面。朝右镜像侧面，帧裁切、脚底支点和缩放见 [assets.ts](../src/core/assets.ts) |
| [solace.mp3](../src/assets/audio/battle/solace.mp3)，`school-solace` | Scott Buckley 作曲的[《Solace》](https://www.scottbuckley.com.au/library/solace/)，用户提供的原始 MP3。教学楼入口按需加载，从休息站到通讯及三小关连续播放 |
| [rapid5.mp3](../src/assets/audio/battle/rapid5.mp3) | PeriTune（むつき醒 / Sei Mutsuki）作曲的[《Rapid5》](https://peritune.com/blog/2021/03/15/rapid5/)，用户提供的原始 MP3。天台战开始时循环播放，暂停时同步暂停 |

两首音乐均按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans) 署名，音源文件沿用用户提供的版本。发行时记录曲名、作者、来源及许可链接，后续剪接或制作循环版时注明修改。PeriTune 对该曲发布日期的许可说明见[利用条款](https://peritune.com/about/)。

棱镜卫士的运行时图集由 OpenAI 内置图像工具根据仓库提供的[正面](../art/reference/monsters/m4/PrismGuard_C_Front.png)、[侧面](../art/reference/monsters/m4/PrismGuard_C_Side.png)及[背面](../art/reference/monsters/m4/PrismGuard_C_Back.png)参考生成。沿用白色装甲和琥珀晶盾，透明底，地面影子由运行时绘制。按 Demo 占位素材管理。

### 地图生成提示词

每张图的完整提示词由同一段风格提示词和对应的地图提示词拼接。

共用风格

> Create one finished full-bleed widescreen 16:9 environment bitmap for an original Japanese anime sci-fi school top-down action game. Fixed high oblique top-down orthographic camera, yaw zero: floor axes align to screen horizontal/vertical, with the visible faces of north walls, no rotated isometric diamond, no horizon perspective. Style inputs 1 and 2 are references for the clean hand-painted anime finish and white ceramic / slim champagne metal campus architecture only. Use the same coherent new zone palette of moonstone white ceramic, muted periwinkle and slate-blue structures, lavender mist, ice cyan lit glass, tiny warm amber details. Soft diffuse overcast skylight, finely painted texture and crisp legible tile edges. Moody, luminous and full color. This area belongs to the same school but is much cooler and quieter than the sunny green outdoor garden. Entire scene is an actual in-game map, only a single playable floor in view, with small props at human scale. Keep route surfaces visually uncluttered for a 45-pixel tall player at 1280x720. No people, no humanoids, no monsters, no text, no labels, no UI, no watermark, no framing.

悬浮教学楼入口

> Map: entry apron of a floating teaching building, stable exterior platform in deep violet clouds. The building runs along the very top, a row of lavender school windows and a striking central white framed double entrance door at x50% y25%. To its left at x34% y37% place ONE small distinctive teal illuminated campus rest kiosk with a slim canopy, a bench and two amber lights. A broad uninterrupted rectangular pearl tile landing from x15–85%, y36–79%, horizontal clean front lip at y80%, thin translucent glass side rails. A shorter path from bottom centre attaches near x50% y80% and extends down into the frame. Pale violet cloud abyss beyond the rails, a few offset small levitating tile pieces well off platform. Camera wide, make the entrance landing and walkable edges extremely readable.

断裂走廊

> Map: dislocated indoor school corridor broken in mid-air. Two large horizontal polished rectangular corridor wings with broken rear walls, white door frames and teal glass. The walkable floor is a clear U shape: west wing from x13–43% y30–75%, east wing from x57–87% y28–75%; at the lower front a visibly INTACT broad horizontal connector crossing x35–65% y63–80% unites both wings. Central open dark indigo cloud chasm from x43–57% y22–63% with exposed shattered rear tile edges, no route across that gap. Show a few corridor fragments visibly suspended above that abyss, no debris cluttering the path. North wall at x76% has one lit lavender doorway to the next classroom. No roof, straight floor axes, enough clear pale flooring to walk all the way around the chasm via the foreground span.

失重教室

> Map: weightless modern classroom, high-clearance room with its roof removed. Broad uninterrupted cool pearl rectangular classroom floor x12–88% y31–83%, clear central and right aisle. Back wall is an iconic full-width series of big school windows along y8–32%. Through windows show a distinctly UPSIDE-DOWN detailed coastal city, attached at the top and skyscrapers pointing downward into violet sky, framed by window mullions. At left and upper centre in front of windows, neatly spaced recognizable tan school desks, open books and small terracotta plant pots hang in midair at staggered heights with clearly separated soft shadows. Leave the lower half and right aisle quiet clean tiles. Exit door on right part of upper wall. Readable plain architecture with cutaway sidewalls, floating props mainly in the background half.

晶化实验区

> Map: split-level science lab and stable anchor room, top-down orthographic cutaway. One broad rectangular playable science lab platform with x13–88% y33–82% floor. Left edge and rear have low cabinets, glass sample vials and neatly integrated white lab benches hugging walls. The entire MIDDLE of the walkable floor has been replaced by an extensive FLUSH flat sheet of transparent faceted ice-blue crystal fused to pearl tiles, pale and legible, with visible slab beneath it. Upper left wall has lab doorway. On the right half of the back wall at x75% y30% show a distinct tall thin vertical space rift of icy white-lavender light, revealing a separate offset upper school landing visible through the tear; dark violet clouds beyond. Small compact floor-mounted technical anchor on the right side near the rift with a turquoise ring, no other main objects in the middle. Magical sci-fi refractions, spare blue-violet atmosphere and clear continuous route across the solid crystal floor.

晶化实验区传送台对齐提示词

> Precise object edit of the supplied game level bitmap, the edit target. Preserve the original ultra-wide 16:9 frame, white-blue anime environment painting, pixel composition, perspective, floor geometry, lab furniture, railings, and the rift itself. Make ONLY one small local object move in the upper-right of the image. The existing single cyan circular teleporter is now slightly to the right of the purple vertical rift. Slide the entire teleporter with contact shadow about 70 original-image pixels directly LEFT (its current cyan disc center is about x=1477/y=389 of 1672x941, target x≈1407/y≈389, i.e. 84.2% width and 41.3% height). Keep its size/design and y level, so it is symmetrically centered below the bottom of the vertical tear, visibly on the lab floor in FRONT of the rift. The glowing cracks frame it from behind, and the school landing inside the rift visually reads as the teleport destination. Fill the original moved object's footprint with continuous existing pearl floor tiles and restore straight grout lines in exactly the same grid. There is ONE pad in the image. Do not recrop, repaint the rest of the map, move the rift, shift background or architecture, add objects, effects, arrows, marks, labels, text, UI, player, or symbols. Render the full scene without a border.

晶化实验区闭合画面提示词

> Precise object edit, closed-rift variant of the supplied original Japanese anime game map. This image is the direct edit target. Preserve the exact 1672×941 full-bleed framing, 16:9 camera, visual style, colors, tile grid, walls, railings, every major prop and all geometry outside the tear. In the upper-right ONLY, erase the entire two-sided vertical violet lightning rift behind the cyan teleporter, including both bright edges, purple interior, the bridge and building seen through it, its glow and reflection. Carefully reconstruct that narrow strip with the natural continuation of this lab's existing rear windows, white ceramic sill and pale floor tiles, connecting to the existing curved right wall; continue the natural exterior sky above the existing roofline. Nothing supernatural or door-like is present behind the teleporter in this sealed state. Preserve the circular cyan teleporter at x=1407 y=389 pixel-for-pixel with the same orientation, size, blue glow and contact shadow, even the top of its fin. Preserve all left, center, bottom and far right details and the clean original grid. One pad, no added window frames outside the repaired region, no new props, text, characters, UI, border or recrop. This closed still must line up precisely when crossfading to the supplied original.

### 棱镜卫士图集提示词

> Use the three supplied images as exact design and pose references for the same Prism Guard. Image 1 front, image 2 left-facing side, image 3 back. Produce one horizontal three-panel sprite atlas on genuinely transparent alpha, no panels/lines/text, measured uniform full figure height and consistent baseline, generous gutters with each full figure contained in its own third. Left third front, centre third exact profile facing left, right third back. Reproduce faithfully the angular pearl white floating plates, three-part broken halo, amber faceted chest core, vertically held paired oval crystal shields and pointed leg plates. Keep the strong amber backlighting in the spaces between pieces, and preserve the clean anime linework and restrained shading. Clear every background and ground shadow and retain transparent space in the gaps between pieces. No base, shader halo, border, gray field, checkerboard pattern, contact shadow, props, labels or characters besides the three views of this exact guard.

## 第一章 Boss 巡空鳐

### 天台战运行素材

- [空场底图](../src/assets/sky-ray/rooftop.png)为 1672 × 941 PNG，由 OpenAI 内置 ImageGen 从[俯视定格](../art/reference/rooftop-intro/05-rooftop-battle-view.png)移除人物、巡空鳐和投影。按 Demo 占位素材管理，投递前复核。
- [巡空鳐活动原画](../src/assets/sky-ray/RayArt.ts)由 Codex 参照项目内的巡空鳐正面和俯视设定编写，以 Canvas 路径绘制翼膜、躯干、触须与两套带拖尾的晶羽。[SkyRayMotion](../src/enemies/SkyRayMotion.ts) 驱动翼腕、翼尖、躯干和触须，投影共用本体轮廓。Codex 使用 Phaser 在 [SkyRayView](../src/enemies/SkyRayView.ts) 和 [SkyRayEffects](../src/enemies/SkyRayEffects.ts) 中绘制翼尖残光、刃弧、晶砂、掠击余火、潮汐电流和沿天台投影收放的外圈电环，无第三方贴图。
- [转阶段光柱](../src/assets/sky-ray/PillarArt.ts)由 Codex 使用 Canvas 按天台内圈投影绘制。后壁与前壁之间合成实时虚化的巡空鳐，光环、光丝与柱底辉光由落光进度驱动，无外部素材。

空场底图生成提示词如下。

> Edit target: supplied rooftop battle view. Precise object removal for a 16:9 game background plate. Remove ONLY the blue flying manta with all its tendrils, its cast shadow, the small girl and her shadow. Seamlessly restore the pale tile grid and thin continuous gold inlaid rings and centerline beneath them. Keep exactly the existing framing, scale, perspective, three concentric gold rings, sky, clouds, lighting, railing, gate, floating buildings and composition. No creatures, people, new motifs, text, HUD, or effects. Output the empty arena at original aspect ratio, full bleed.

### 造型参考

三张 PNG 由 OpenAI 内置 ImageGen 根据[巡空鳐设定与出场](design/晴空彼侧_世界观设计.md#75-巡空鳐sky-ray)生成，供造型与出场构图评审。A 版人物外观参考项目内的[朝雾凛立绘预览](../art/reference/character%20portrait/A-preview.png)。[生成提示](../art/reference/monsters/m5/Prompts.md)

| 文件 | 设计重点 |
| --- | --- |
| [A · 动画赛璐璐](../art/reference/monsters/m5/sky-ray-a-anime.png) | 选定为 Boss 登场动画的重要参考，以凛的背影交代展翼尺度 |
| [B · 写实晶体](../art/reference/monsters/m5/sky-ray-b-crystal.png) | 厚晶翼的切面、透明体腔与折射 |
| [C · 矿物水彩](../art/reference/monsters/m5/sky-ray-c-watercolor.png) | 层叠半透明鳍片、腹部墨蓝海流与金色尾须 |
| [正面](../art/reference/monsters/m5/sky-ray-front.png) | 沿用 A 版正面设定图。平视展翼，明确卷曲头鳍、眼位和七束金色尾须的挂点 |
| [侧面](../art/reference/monsters/m5/sky-ray-side.png) | 左侧平视，明确躯干厚度、上扬晶翼的侧影及腹部尾须的遮挡 |
| [背面](../art/reference/monsters/m5/sky-ray-back.png) | 背向平视，明确脊背隆起、晶翼后缘与尾须根部 |
| [左侧面备选图](../art/reference/monsters/m5/sky-ray-side-majestic.png) | OpenAI 内置 ImageGen 参考原左侧面与 A 版正面绘制。放大主体，以厚实的翼根和冷色边光加强体量 |
| [左侧面备选图 · 配色修订](../art/reference/monsters/m5/sky-ray-side-majestic-v2.png) | 沿用较近构图，以珠白晶翼、青蓝海流、浅金尾须和蓝灰背景统一三视图色系 |
| [背面 · 结构修订](../art/reference/monsters/m5/sky-ray-back-v2.png) | 以纵向晶脊和左右分流的青色水纹建立背面识别特征 |

三视图均为独立 PNG。侧面和背面使用 OpenAI 内置 ImageGen，以已确认的 A 版正面设定图作为外形与画风参考。

## 第一章序幕

原始素材由用户随仓库工作区提供。Vite 打包运行时素材，Phaser 在启动时预载。作者、可发布许可和署名要求待核实，投递前按占位素材处理。

| 文件 | 规格和用途 |
|---|---|
| [背景 01](../art/reference/background/chapter-01-opening.png) | 1672 × 941 RGB PNG，开场白 |
| [背景 02](../art/reference/background/chapter-02-city-academy.png) | 1672 × 941 RGB PNG，晴海市与星见学园全景，兼作任务界面背景 |
| [背景 03](../art/reference/background/03-clubroom.png) | 1672 × 941 RGB PNG，特活部活动室 |
| [角色 01](../art/reference/character%20portrait/cp01.png) | 1122 × 1402 RGBA PNG，朝雾凛立绘 |
| [角色 05 原图](../art/reference/character%20portrait/cp05.png) | 1122 × 1402 RGBA PNG，七濑真帆立绘参考 |
| [真帆通讯立绘](../src/assets/characters/story/maho-comms-clean.png) | 1122 × 1402 RGBA PNG，资源键 `story-maho`。OpenAI 内置图像工具基于角色 05 原图清理发梢杂边和发卷空隙，沿用原图的表情和姿势。 |
| [背景 04](../art/reference/background/04-garden.png)、[对话框参考](../art/reference/background/dialogue-panel.png) | 空中庭院和对话框布局参考，存于美术参考目录 |
| [角色 A 预览](../art/reference/character%20portrait/A-preview.png) | 立绘应用预览，存于美术参考目录 |

真帆通讯窗复用原有透明立绘。[StoryDialogue.ts](../src/ui/StoryDialogue.ts) 将立绘等比缩采样为双倍分辨率的胸像纹理，保留发梢和透明边缘。活动室对话时，背景与立绘之间叠加一层轻微暗色，以突出人物和字幕。

开场空气声、校铃和手机通知音由 OpenAI Sound 根据第一章演出要求生成，由 48 kHz、16-bit 立体声 WAV 转码为 MP3，按 Demo 占位素材管理。序幕场景按需加载音轨。

| 文件 | 处理和用途 |
|---|---|
| [opening-air.mp3](../src/assets/audio/story/opening-air.mp3) | 提升原始环境声电平并交叉淡化首尾，在序幕开场、天台登场和战后演出期间低音量循环 |
| [school-bell.mp3](../src/assets/audio/story/school-bell.mp3) | 明亮的校园广播下课铃，保留两组铃声及回响，在学园全景显现时播放一次 |
| [campus-afternoon.mp3](../src/assets/audio/story/campus-afternoon.mp3) | KK 作曲的[《昼下がり気分》](https://opentracks.com/en/bgm/detail/4695)，用户提供的 44.1 kHz 立体声 MP3。保留原音频，移除文件内嵌封面。铃声过后淡入，循环播放至序幕结束。使用条件见 [OpenTracks 音频素材许可](https://opentracks.com/en/help/articles/license/) |
| [phone-notice.mp3](../src/assets/audio/story/phone-notice.mp3) | 真帆发来通讯时播放一次，跟随通讯窗口亮起 |

修边提示词原文

> Edit the supplied PNG in place visually as a faithful transparent game portrait cleanup. Clean only the thin cyan and white fringe and stray speckles around the outer hair silhouette and the transparent gaps between curls. Restore clean antialiased translucent edges, retaining fine individual locks. Keep the same framing, face, glasses, open smile, V-sign hand, pose, costume, colors, and exact drawing proportions throughout the solid interior, with the original position on the canvas. Output this one portrait with a genuinely transparent alpha background, without text or a frame.

## 第一章战后演出

- [击败演出](../src/scenes/RooftopDefeat.ts)从巡空鳐实际翼膜采样光点。
- [发现证件](../src/assets/rooftop-ending/notice.png)、[拾起证件](../src/assets/rooftop-ending/pickup.png)、[低头](../src/assets/rooftop-ending/answer.png)、[抬头](../src/assets/rooftop-ending/return.png)均为 1672 × 941 PNG。图片在登场时预载，资源键为 `rooftop-ending-` 加文件主名。拾起镜头的标题与姓名由游戏排版。
- 四张图片由 OpenAI 内置 ImageGen 参考项目登场原画和凛的立绘生成，按 Demo 占位素材管理，投递前复核许可与署名。[参考图与生成提示](../src/assets/rooftop-ending/Prompts.md)

## 稳定节点与巡空鳐登场

以下六张图用于[第一章登场设计](design/rooftop-intro.md)，均为 1672 × 941 PNG。分镜 04 为用户提供的参考图，按原样归档。其余五张由 OpenAI 内置 ImageGen 生成，参考用户图与[晶化实验区地图](../src/assets/levels/floating-school-lab.png)中的造型、光照或校舍材质。游戏进入稳定区或天台演出时按需加载对应图片。按 Demo 占位素材管理，投递前核对发布许可与署名。

| 文件 | 用途 |
|---|---|
| [stable-node-map.png](../art/reference/rooftop-intro/stable-node-map.png) | 资源键 `stable-node-map`，用作稳定区地图和通讯背景。包含通讯终端、补给柜与天台楼梯 |
| [01-rooftop-threshold.png](../art/reference/rooftop-intro/01-rooftop-threshold.png) | 凛跨过门槛 |
| [02-cloud-plaza.png](../art/reference/rooftop-intro/02-cloud-plaza.png) | 展翼前的空旷云上广场 |
| [03-ray-surfacing.png](../art/reference/rooftop-intro/03-ray-surfacing.png) | 巡空鳐露出翼尖 |
| [04-sky-ray-reveal.png](../art/reference/rooftop-intro/04-sky-ray-reveal.png) | 仰视巡空鳐完全展翼，登场演出定格在此。用户参考原图 |
| [05-rooftop-battle-view.png](../art/reference/rooftop-intro/05-rooftop-battle-view.png) | 仅归档为站位参考和空场底图的生成来源，演出与预演均不加载。B-59 使用内置 ImageGen 缩小巡空鳐和地面投影 |
| [preview.html](../art/reference/rooftop-intro/preview.html) | 在浏览器离线播放四镜预演，静音 |

### 图像生成提示词

`stable-node-map.png`

> Create ONE full-bleed 16:9 anime game environment background, a top-down fixed-camera orthographic 2.5D arena map for a Taiwanese/Japanese-inspired school action RPG. Input 1 is the PREVIOUS MAP and serves only as a style and architectural reference, create a NEW much smaller distinct room. A rooftop maintenance landing that became a safe space in a spatial rift. Match camera angle, violet foliage, cream-white slightly weathered tiled concrete, brushed champagne metal, gentle lilac shadows and pale cyan glass. The screen has at least 62% readable, contiguous flat walkable light tile floor, no objects on the main route. At (14%, 74%) an ingress from the laboratory through a tiny softly luminous lilac slit in a door frame on left edge which connects directly to floor. At (45%, 31%) against north wall is a low distinctive ring-shaped white and brass communications calibration console with cyan screen and 3 steady mint indicators, accessible from its south. At (71%, 68%) on the right lower side is ONE small supply alcove, a warm orange-white emergency wall locker with cross symbol and a crate tucked into the wall, accessible from its left. At (76%, 19%) toward north right, one broad straight run of five shallow stairs UP to a visibly OPEN rectangular rooftop service doorway, with white-blue sunlight pouring down the stairs and a narrow brass strip aligned with them. Human scale, stair bottom flush to the same floor, scale player approx 6% picture height. Grey railings and planter silhouette delineate all genuine walking limits. Clear sight from entrance to terminal, supply, and stairs. Fragments of school and clouds outside beyond the right glass only. Ground-level details only, light texture density. One room filling the frame edge to edge, no diorama slab, no collage, no text lettering, no UI, no characters, no second exit.

`01-rooftop-threshold.png`

> ONE cinematic anime background keyframe in wide 16:9, not a storyboard sheet. Input 1 is school architecture / material reference only (white glazed tile and champagne trim), input 2 is the exact heroine, door jamb and daylight world continuity reference. New earlier shot, camera following behind the same tiny teenage silver long ponytail schoolgirl Rin, red diagonal harness, grey and white school uniform, short dark skirt, dark socks and boots, standing in rear 3/4 view on the last two steps of a short real school rooftop service staircase, one hand just off the concrete door jamb, sword lowered at her side, looking straight ahead. The dark cool lilac maintenance stairwell frames a big open rectangular threshold with worn white concrete, small brass tread trim and sparse ivy at the top. Bright white sunlight spills down the short stairs, just a narrow sliver of blue sky and cloud through the doorway, teasing the reveal. Natural exposure with nice detail in shadows, backlit contour on ponytail, moderate contrast, readable shoe placement, foreground tiles, implied upward movement. Hand-painted clean anime cinematic style, beautiful mature lighting, shared colors. Only ONE figure, no creature, no subtitles or lettering, no border, no HUD.

`02-cloud-plaza.png`

> EDIT the supplied anime frame into the earlier shot of this same cinematic. Single full-bleed wide 16:9 frame. KEEP camera framing, sky blue color, far floating school fragments, curved metal railing, beige circle-arc tiled rooftop, foliage and concrete door posts on both edges and the small same silver ponytail girl from behind standing at x50% near bottom. Preserve lighting, placement and crisp painted anime style. Completely remove the giant blue ray, all its translucent fins, all gold streamers, all floating sparks, replacing them with a gorgeous empty clear blue sky with just sparse fine cirrus. Keep the big cumulus bank low behind the curved railing. View from the entrance onto a huge circular rooftop above the clouds. Details of tiled radial arcs on walkway. Goal is the calm beat before the beast rises. No creature, shadow silhouette, lettering, text, HUD, frames or panels.

`03-ray-surfacing.png`

> ONE wide 16:9 anime cinematic keyframe from the same location immediately BEFORE the fully unveiled creature in input reference. Same architecture, actress and creature design; change camera physically to a very low three-quarter SIDE view along the same curved sunlit rooftop railing, no thick doorway framing in this cutaway. Foreground lower left includes Rin in same grey-white school uniform and red diagonal sash and silver ponytail, small in frame, from behind at the railing. Cloud bank beyond railing across the bottom half begins pushing apart and rolling from the right horizon; show ONLY THE CROWN and leading edge of ONE enormous upturned wing-tip of the reference's cyan translucent manta-ray half-emerging from deep in the clouds at middle right. Its rest is still concealed behind and below the thick white cloud layer; cloud overlaps and wraps around the emerging fin. Crescent wing edge shines frosted pearly pale blue, faint ocean blue inner whirlpool lines visible. Do not show full wingspan, fully revealed face, full body or straight gold streamers yet. Atmospheric scale, pale sunlight and distant floating school fragments. Painterly crisp high end Japanese anime game background, curious and majestic mood, no text, no HUD, one figure only.

`05-rooftop-battle-view.png`

> ONE wide 16:9 fixed-camera top-down (about 65 degrees down, orthographic) 2.5D anime action RPG combat map concept, the SAME rooftop location of input 1 in actual battle perspective, take gameplay camera readability from input 2. Fully visible single huge circular weathered ivory tiled plaza suspended over fluffy cumulus, wearing thin curved metal rails with ivy at outside edge, broken floating school buildings beyond the perimeter. One rectangular service door and short landing at bottom-center of ring behind the entrance, match brass trim and worn concrete; mostly uniform bright warm floor, only thin concentric inlaid concentric circles and a north-south seam as landmarks, open all around with no pillars/planter islands. A SINGLE giant lifted blue-white crystalline manta silhouette based on input 1 hovers above the far north third of floor; depict dorsal top/front view with swept up curling tips, cyan translucent whorls, and short trailing gold wisps, subtle soft shadow beneath clearly readable. Frame Boss wingspan around 37% screen width so the combat floor stays legible, facing lower side of screen, facing the only tiny silver-haired schoolgirl on southern walkable tiles. Safe open walk space north and south of the ring. Same clear sky clouds and sun direction as input 1, hand-painted anime backgrounds; seamless full image, no lettering, no HUD, no health bar, no overlays, no cutaway, no grid lines other than paving.

原图基础上的 B-59 缩放提示词

> Use case: precise-object-edit. Edit the supplied exact wide 16:9 anime rooftop game keyframe. Change only the cyan crystalline manta boss and its cast shadow. Uniformly scale down the entire existing creature (both wings, body and gold tendrils) around its center at x=50%, keeping it hovering in the north half, facing the heroine. Its new total wingtip-to-wingtip width must be 19.5–20.5% of the full frame width, roughly 330–340 pixels at the original 1672-pixel width, or about 50–52% of its current wingspan. This makes the wingspan just 8–12% wider than the SMALLEST inner concentric gold circle directly in front of it (that circle is about 18% of the frame width; do not measure the middle ring). In normalized x coordinates the new left and right wingtips should be around 40% and 60%, respectively. Preserve its exact translucent deep blue lighting, crystalline shape and trailing gold wisps. Scale the old shadow footprint with the creature and fill every area it formerly covered by continuing the existing stone tiles, grout and gold inlay seamlessly. Lock the camera and canvas framing, preserve the floor markings (including all three rings at their original sizes), stone platform, rails, doorway, heroine and her shadow at their exact sizes and positions, and preserve clouds, floating buildings, daylight and color. Keep the whole platform visible as in the input. No new UI or text. Output one image of the revised full keyframe.
