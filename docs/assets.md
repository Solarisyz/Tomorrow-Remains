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

待机帧规格如下。将确认可用的文件放入对应路径，再重启 Vite 或重新构建。

| 项目 | 规格 |
|---|---|
| 路径和资源键 | `src/assets/characters/e/idle.png`，`character-e-idle` |
| 图像 | 256 × 256 RGBA PNG，真透明背景，保留完整身体和发尾。朝屏幕右下方，沿用参考包的固定斜俯视角 |
| 脚底和留白 | 脚底支点在画布 `(128, 230)`，可见图形顶部约为 `y = 25`，四周至少留 8% 透明区 |
| 游戏显示 | 画布显示为 100 × 100 px，可见人物约 80 px 高，脚底对齐阴影中心。水平镜像时斜挎包也会换边 |

当前包内只有 RGB 参考图，游戏显示 `trainee`。待机帧接入后仍为静态显示，跑步循环需要单独的连续帧素材。

## 训练场占位素材

下列占位资源由项目代码或程序生成。

| 路径 | 规格和生成方式 | 替换约定 |
|---|---|---|
| `src/assets/trainee.png` | 64 × 64，透明底程序绘制角色 | 图像中心配合角色模块的偏移，碰撞尺寸独立配置 |
| `src/assets/training-sword.png` | 72 × 24，透明底程序绘制长剑 | 剑尖朝 +X，原点在握柄处 |
| `src/assets/training-dummy.png` | 56 × 64，透明底程序绘制木桩 | 图像中心配合木桩模块的偏移 |
| `src/assets/wood-hit.wav` | 22,050 Hz，16-bit 单声道合成音效 | 木桩实际扣血时播放，音量独立配置 |
| `src/levels/TrainingRoom.ts` | Phaser Graphics 生成地面、标记和障碍贴图，重开时复用 | 可替换地面与障碍美术，碰撞仍读取 JSON 配置 |

## 日曜广场

| 路径或资源键 | 规格和生成方式 |
|---|---|
| [academy-plaza.png](../src/assets/levels/academy-plaza.png)，`academy-plaza` | 1672 × 941 PNG。OpenAI 内置图像生成工具原创绘制，以用户附图作为学园氛围参考。菜单和关卡共享底图 |
| `academy-scout`、`academy-sentry` | 64 × 64 程序化贴图，由 [AcademyRobot.ts](../src/enemies/AcademyRobot.ts) 绘制，场景启动时缓存 |

底图提示词要求原创 16:9 俯视学园广场，浅蓝瓷砖、细青色八边形地标、象牙白科研楼、蓝色玻璃、外围花坛与樱花树、下沿金色入口。明亮晨光、手绘动画风，中央战斗区域留空。生成图暂作为 Demo 美术，投递发布前核对许可与署名。
