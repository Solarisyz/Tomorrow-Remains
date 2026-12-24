# Tomorrow Remains

2D 俯视角动作 Roguelite Demo。PC 浏览器主菜单提供两个独立入口。「日曜广场」是科技学园的第一关，清理两个波次后可预览强化选择。「训练营」用于自由练习移动、瞄准和观察长剑挂点。

## 安装与启动

使用 Node.js 22.12+（22.x）或 24+，以及随附的 npm。在仓库根目录运行以下命令，打开 Vite 打印的本地地址。

```sh
npm ci
npm run dev
```

## 操作

| 操作 | 按键 | 适用场景 |
|---|---|---|
| 八方向移动 | `W` `A` `S` `D` | 第一关、训练营 |
| 瞄准 | 鼠标 | 第一关、训练营 |
| 挥剑 | 左键点击或按住 | 第一关 |
| 选择强化 | 左键点击卡片 | 第一关通关界面 |
| 暂停或继续 | `Esc` | 第一关、训练营 |
| 重开当前场景 | `R` | 第一关、训练营 |
| 返回主菜单 | `M` | 第一关、训练营 |
| 显示调试信息 | `F2` | 训练营 |

画布按 1280 × 720 设计，随窗口等比缩放。关卡玩法见 [关卡设计](docs/design/academy-plaza.md)。

## 检查与生产预览

在仓库根目录运行以下命令。`npm run preview` 提供 `dist/` 的本地预览地址。

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

成员 A 的接入点见 [架构与共享接口](docs/architecture.md)。占位资源见 [素材清单](docs/assets.md)。
