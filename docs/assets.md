# V0.1 素材清单

所有素材均为本项目 V0.1 使用代码原创生成的占位资源，无第三方素材或署名要求。资源入口在 [assets.ts](../src/core/assets.ts)，加载键用于场景与模块共享。

| 路径 | 规格和生成方式 | 替换约定 |
|---|---|---|
| `src/assets/trainee.png` | 64 × 64，透明底程序绘制角色 | 图像中心配合角色模块的偏移，碰撞尺寸独立配置 |
| `src/assets/training-sword.png` | 72 × 24，透明底程序绘制长剑 | 剑尖朝 +X，原点在握柄处 |
| `src/assets/training-dummy.png` | 56 × 64，透明底程序绘制木桩 | 图像中心配合木桩模块的偏移 |
| `src/assets/wood-hit.wav` | 22,050 Hz，16-bit 单声道合成音效 | 木桩实际扣血时播放，音量独立配置 |
| `src/levels/TrainingRoom.ts` | Phaser Graphics 生成地面、标记和障碍贴图，重开时复用 | 可替换地面与障碍美术，碰撞仍读取 JSON 配置 |
