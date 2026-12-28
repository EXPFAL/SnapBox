# SnapBox

> **Snap（扫码闪连 / 利落手感） + Box（致敬 Xbox 手柄生态）**
> 面向 Windows 本地多人联机（Couch Co-op）的现代、低延迟、跨平台手机虚拟 Xbox 手柄。

- 详细规划见 [PLAN.md](./PLAN.md)
- 开放通信协议规范见 [docs/PROTOCOL.md](./docs/PROTOCOL.md)

## 核心特性（v0.1.0）

- **零安装扫码即玩**：手机连接同一 Wi-Fi，扫码即可打开内置网页手柄（兼容 iOS Safari / Android Chrome）。
- **1P~4P 多人槽位管理**：可视化色标、60s 断线重连保号、实时 Xbox 手柄透视、RTT 测速、换位、踢人与锁房。
- **低延迟开放协议**：SnapBox Protocol v1（18B 小端二进制输入帧 + 4B 双马达震动与 LED 回传帧 + JSON 信令）。
- **触控手感与布局系统**：`Pointer Events` 独立多指防串键、固定/浮动摇杆、死区与灵敏度调节、八向滑动十字键、3 套预设布局（标准 Xbox / 派对简易 / 动作格斗）及可视化拖动/缩放/显隐编辑器。
- **Windows 桌面体验**：Tauri v2 轻量原生壳、系统托盘常驻、ViGEmBus 驱动检测与一键启动/下载引导、Windows 防火墙一键放行助手，无驱动时优雅降级「预览模式」。

## 目录结构（Monorepo）

| 路径 | 说明 |
| :--- | :--- |
| `docs/PROTOCOL.md` | SnapBox Protocol v1 开放通信协议规范 |
| `packages/protocol` | `@snapbox/protocol` — 共享协议常量、类型、二进制帧编解码与单元测试 |
| `apps/desktop` | `@snapbox/desktop` — PC 桌面端 UI（React 19 + TypeScript + Vite） |
| `apps/controller` | `@snapbox/controller` — 手机扫码网页手柄端（React 19 + TypeScript + Vite） |
| `src-tauri` | Tauri v2 + Rust 后端（`axum`、`rust-embed`、`vigem-rust`、系统托盘与环境诊断） |
| `scripts/generate-icons.mjs` | 用 Tauri CLI 从 `apps/public/snapbox.svg` 生成 Windows 和手机主屏幕图标 |

## 快速测试与开发命令

```bash
# 安装依赖
npm install

# 生成 Tauri 应用图标
node scripts/generate-icons.mjs

# 运行 TS 单元测试（协议 + 手柄触控/布局）
npm run test

# 类型检查与构建全部前端包
npm run typecheck
npm run build

# 运行 Rust 后端单元与 WebSocket 集成测试
cargo test --manifest-path src-tauri/Cargo.toml

# 启动桌面端开发模式
npm run tauri:dev

# 打包 Windows Release 可执行文件与 NSIS 安装包
npm run tauri:build
```

打包产物位置：
- 单文件绿色运行：`src-tauri/target/release/snapbox.exe`
- Windows 安装包：`src-tauri/target/release/bundle/nsis/SnapBox_0.1.0_x64-setup.exe`
