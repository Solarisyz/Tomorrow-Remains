# Tomorrow Remains

2D 俯视角动作 Roguelite Demo。V0.1 提供一个可直接启动的 PC 浏览器训练场，用于测试移动、瞄准、长剑挂点和木桩受击接口。

## 安装与启动

使用 Node.js 22.12+（22.x）或 24+，以及随附的 npm。在仓库根目录运行以下命令，打开 Vite 打印的本地地址。

```sh
npm ci
npm run dev
```

## 操作

| 操作 | 按键 | V0.1 状态 |
|---|---|---|
| 移动 | `W` `A` `S` `D` | 八方向移动，斜向速度归一化 |
| 瞄准 | 鼠标 | 长剑随瞄准独立旋转 |
| 普通攻击、武器特殊攻击 | 左键、右键 | 采集输入 |
| 闪避、角色技能 | `Space`、`J` `K` `L` | 采集输入 |
| 暂停或继续 | `Esc` | 冻结玩法场景 |
| 重开训练 | `R` | 复位角色和木桩 |
| 显示调试信息 | `F2` | 显示 FPS、坐标和碰撞区域 |

画布按 1280 × 720 设计，随窗口等比缩放。训练木桩可由攻击模块调用受击接口。

## 检查与生产预览

在仓库根目录运行以下命令。`npm run preview` 提供 `dist/` 的本地预览地址。

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

成员 A 的接入点见 [架构与共享接口](docs/architecture.md)。占位资源见 [素材清单](docs/assets.md)。
