# SnapBox

> **Snap（扫码闪连 / 利落手感） + Box（致敬 Xbox 手柄生态）**
> 面向 Windows 本地多人联机（Couch Co-op）的现代、低延迟、跨平台手机虚拟 Xbox 手柄。

- 详细规划见 [PLAN.md](./PLAN.md)
- 开放通信协议规范见 [docs/PROTOCOL.md](./docs/PROTOCOL.md)

## 目录结构（Monorepo）

| 路径 | 说明 |
| :--- | :--- |
| `docs/PROTOCOL.md` | SnapBox Protocol v1 开放通信协议规范 |
| `packages/protocol` | `@snapbox/protocol` — 共享协议常量、类型、二进制帧编解码与单元测试 |
| `apps/desktop` | `@snapbox/desktop` — PC 桌面端 UI（React 19 + TypeScript + Vite） |
| `apps/controller` | `@snapbox/controller` — 手机扫码网页手柄端（React 19 + TypeScript + Vite） |
| `src-tauri` | Tauri v2 + Rust 后端（`snapbox`） |
| `scripts/generate-icons.mjs` | 零依赖 PNG / ICO 应用图标生成脚本 |

## 常用命令

```bash
# 安装依赖
npm install

# 生成 Tauri 应用图标
node scripts/generate-icons.mjs

# 运行协议单元测试（TS）
npm run test

# 类型检查与构建全部前端包
npm run typecheck
npm run build

# 运行 Rust 后端单元测试（需先执行 npm run build 与图标生成）
cargo test --manifest-path src-tauri/Cargo.toml

# 启动桌面端开发模式
npm run tauri:dev

# 打包桌面端
npm run tauri:build
```
