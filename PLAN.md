# SnapBox 项目开发计划书

> **Snap（扫码闪连 / 利落手感） + Box（致敬 Xbox 手柄生态）**
> 面向 Windows 本地多人联机（Couch Co-op）的现代、低延迟、跨平台手机虚拟 Xbox 手柄。

- **项目名称**：SnapBox
- **工作区路径**：`D:\GAME\SnapBox`
- **参考项目**：[DecidedX/EMotion-Desktop](https://github.com/DecidedX/EMotion-Desktop)
- **目标版本**：v0.1.0（MVP） → v1.0.0（完整打磨）
- **文档日期**：2026-12-28

---

## 1. 项目概述与背景

### 1.1 原版痛点与改进方向

参考原项目 `EMotion-Desktop`（基于 C# WPF + .NET 6 + ViGEmBus，需搭配独立安卓客户端使用），结合本地多人联机实际体验，SnapBox 针对核心痛点进行彻底重构：

| 维度 | EMotion-Desktop 原版痛点 | SnapBox 解决方案 |
| :--- | :--- | :--- |
| **安装与运行环境** | 需手动安装 `.NET 6.0` 运行时与 ViGEmBus，配置繁琐 | Tauri v2 轻量原生打包，复用系统自带 WebView2；无驱动时自动降级「预览模式」并提供一键引导 |
| **跨平台兼容** | 仅支持配套安卓 App，iPhone 朋友无法参与 | **扫码即开网页端**，同时兼容 **iOS Safari** 与 **Android Chrome**，零安装上手 |
| **连接与多人管理** | 配对繁琐、容易断连、1P~4P 归属不清 | 局域网自动探测 IP + 大号二维码扫码即连；**1P~4P 可视化槽位**、断线重连保号、支持换位/踢人/锁房 |
| **延迟与触控手感** | 摇杆跟手度一般、多点触控易串键、延迟高 | 二进制紧凑帧（18 字节）WebSocket 传输（目标局域网延迟 < 5ms）；基于 `Pointer Events` 独立 `pointerId` 的防串键引擎 + 浮动摇杆/死区调节 |
| **按键布局** | 布局死板，不同游戏无法切换 | 内置 **3 套开箱即用预设**（标准 Xbox / 派对简易 / 动作格斗）+ 手机端可视化拖动/缩放/透明度编辑器 |
| **视觉与反馈** | 界面老旧，无按键预览，无震动回传 | Xbox 暗色磨砂 + 活力绿现代 UI；PC 端实时手柄状态透视 + 双马达震动回传（Android 网页马达 / iOS 视觉脉冲 / 协议预留原生马达） |
| **生态扩展性** | 私有封闭配合方式 | 独立开放 **SnapBox Protocol v1**，后续可无缝接入原生 iOS/Android App 或第三方客户端 |

### 1.2 产品定位

- **第一阶段核心形态**：Windows 桌面端 + 局域网零安装扫码网页手柄（iOS / Android 浏览器即开即玩）。
- **长期演进能力**：保持通信协议开放与版本化，随时可扩展原生移动端 App（解锁 iOS 原生 Taptic/Core Haptics 震动、后台保活、更高采样率等能力）。

---

## 2. 技术架构选型

### 2.1 技术栈

| 层级 | 技术选型 | 选型理由 |
| :--- | :--- | :--- |
| **PC 桌面壳与后端** | **Tauri v2（Rust）** | 体积小、内存低、原生 Windows 体验，无 .NET 运行时依赖，复用 Edge WebView2 |
| **虚拟手柄驱动层** | **`vigem-rust` (v0.2.2+) + ViGEmBus** | 纯 Rust 对接 ViGEmBus，原生模拟 Xbox 360（XInput）手柄并接收双马达震动与 LED 编号通知 |
| **局域网服务** | **`axum` + `tokio`（HTTP / WebSocket）** | 高性能异步服务；手机网页端构建产物直接内嵌进桌面端二进制，单程序开箱即用 |
| **PC 桌面端前端** | **React 19 + TypeScript + Vite** | 现代化 UI 生态成熟，与手机端共享协议包与组件规范 |
| **手机网页手柄端** | **React 19 + TypeScript + Vite** | 轻量高效，专为高刷触控与 `Pointer Events` 交互优化，构建后内嵌至 Rust 静态资源服务 |
| **共享协议包** | **TypeScript (`packages/protocol`) + 文档** | 统一编解码二进制帧与 JSON 信令，确保双端与未来原生 App 行为一致 |

### 2.2 系统架构图

```mermaid
flowchart LR
    subgraph Clients["移动端与外部客户端"]
        WebIOS["iOS Safari (扫码网页手柄)"]
        WebAnd["Android Chrome (扫码网页手柄)"]
        NativeApp["未来原生 App / 第三方客户端"]
    end

    subgraph Desktop["SnapBox Windows 桌面端 (Tauri v2)"]
        UI["PC 控制面板 (React + TS)"]
        subgraph RustCore["Rust 核心后端"]
            Axum["局域网服务 (axum + tokio HTTP/WS)"]
            Static["内嵌手机网页静态资源"]
            Room["房间与槽位管理 (1P~4P / 保号 / 锁房)"]
            Vigem["ViGEmBus 适配层 (vigem-rust / 预览降级)"]
        end
    end

    Driver["Windows ViGEmBus 驱动 (XInput)"]
    Game["本地联机游戏 (1P~4P)"]

    WebIOS <-->|"WebSocket (/ws) + HTTP"| Axum
    WebAnd <-->|"WebSocket (/ws) + HTTP"| Axum
    NativeApp -.->|"SnapBox Protocol v1"| Axum
    Static --> Axum
    Axum <--> Room
    Room <-->|"Tauri IPC / Events"| UI
    Room <-->|"输入帧 / 震动与 LED"| Vigem
    Vigem <-->|"虚拟 Xbox 360 手柄"| Driver
    Driver <-->|"XInput 读键 / 震动回传"| Game
```

### 2.3 推荐目录结构（Monorepo）

```text
D:\GAME\SnapBox\
├── PLAN.md                      # 项目开发计划书（本文件）
├── docs/
│   └── PROTOCOL.md              # SnapBox Protocol v1 开放协议规范
├── package.json                 # npm workspaces 根配置
├── packages/
│   └── protocol/                # 共享协议定义、常量与二进制编解码（TS）
│       ├── package.json
│       └── src/
├── apps/
│   ├── desktop/                 # PC 桌面端 UI（React + TS + Vite）
│   │   ├── package.json
│   │   └── src/
│   └── controller/              # 手机扫码网页手柄端（React + TS + Vite）
│       ├── package.json
│       └── src/
└── src-tauri/                   # Tauri v2 + Rust 后端（axum 服务、房间管理、vigem-rust）
    ├── Cargo.toml
    ├── tauri.conf.json
    └── src/
```

---

## 3. 开放通信协议设计（SnapBox Protocol v1 草案）

- **传输通道**：局域网 WebSocket（`ws://<host>:<port>/ws`）。
- **设计原则**：低频信令使用 **JSON 文本帧**（可读、易扩展、方便调试），高频输入与震动使用 **小端序（Little-Endian）二进制帧**（零冗余开销、极低延迟）。
- **开放扩展性**：任何未来原生 iOS/Android App 或第三方工具只需按此规范实现 WebSocket 客户端，即可完整接入房间管理、低延迟手柄输入与双马达震动回传（如原生线性马达）。

### 3.1 JSON 控制信令（文本帧）

| 消息 `type` | 方向 | 说明与关键字段 |
| :--- | :--- | :--- |
| `hello` | Client → PC | 握手入房：`protocolVersion`, `deviceId`（本地持久化 UUID，用于重连保号）, `nickname`, `clientType`（如 `web-ios` / `web-android` / `native`）, `userAgent` |
| `welcome` | PC → Client | 入房成功确认：`slot`（`0..3`，对应 1P~4P）, `roomLocked`, `players`（房间槽位概览）, `serverVersion`, `previewMode` |
| `slot_update` | PC → Client | 槽位变更/交换通知：`players` 列表更新、当前客户端的新 `slot` |
| `ping` | 双向 | 延迟测算与保活：`ts`（客户端时间戳） |
| `pong` | 双向 | 心跳响应：`ts`（原样回传用于计算 RTT ms） |
| `kick` | PC → Client | 踢出通知：`reason` |
| `room_lock` | PC → Client | 房间锁定状态广播：`locked`（布尔值） |
| `error` | PC → Client | 异常通知：`code`（如 `ROOM_FULL` / `ROOM_LOCKED` / `VERSION_MISMATCH`）, `message` |

### 3.2 二进制高频手柄输入帧（Client → PC，固定 18 字节）

字节序：**Little-Endian**。

| 偏移 (Byte) | 长度 | 字段名 | 类型 | 取值与说明 |
| :---: | :---: | :--- | :--- | :--- |
| `0` | 1 | `msgType` | `u8` | 固定 `0x01`（Gamepad Input State） |
| `1..2` | 2 | `seq` | `u16` | 递增帧序号，用于丢包/乱序检测 |
| `3..4` | 2 | `buttons` | `u16` | Xbox 360 按键位掩码（D-Pad 上下左右、Start/Menu、Back/View、LS、RS、LB、RB、Xbox/Guide、A、B、X、Y） |
| `5` | 1 | `lt` | `u8` | 左扳机 LT（`0..255`） |
| `6` | 1 | `rt` | `u8` | 右扳机 RT（`0..255`） |
| `7..8` | 2 | `lx` | `i16` | 左摇杆 X 轴（`-32768..32767`，右为正） |
| `9..10` | 2 | `ly` | `i16` | 左摇杆 Y 轴（`-32768..32767`，上为正） |
| `11..12` | 2 | `rx` | `i16` | 右摇杆 X 轴（`-32768..32767`，右为正） |
| `13..14` | 2 | `ry` | `i16` | 右摇杆 Y 轴（`-32768..32767`，上为正） |
| `15` | 1 | `flags` | `u8` | 预留标志位（如 bit0: 强制归零/失焦释放） |
| `16..17` | 2 | `reserved` | `u16` | 对齐与后续扩展预留，当前填 `0` |

> 目标指标：局域网端到端 RTT 稳定在 **5ms 以内**；切后台/断触/断连时立即下发全归零报告，避免游戏角色“卡按键”。

### 3.3 二进制震动与状态回传帧（PC → Client，固定 4 字节）

字节序：**Little-Endian**。

| 偏移 (Byte) | 长度 | 字段名 | 类型 | 取值与说明 |
| :---: | :---: | :--- | :--- | :--- |
| `0` | 1 | `msgType` | `u8` | 固定 `0x02`（Rumble & LED Feedback） |
| `1` | 1 | `largeMotor` | `u8` | 大马达（低频重震）强度（`0..255`） |
| `2` | 1 | `smallMotor` | `u8` | 小马达（高频轻震）强度（`0..255`） |
| `3` | 1 | `led` | `u8` | XInput 分配的玩家灯编号（`0..3`，异常/未分配为 `0xFF`） |

---

## 4. 核心功能模块设计

### 4.1 PC 桌面端

- **1P ~ 4P 多人联机槽位管理**
  - 4 个可视化玩家槽位卡片，独立高辨识度色标：**1P 绿 / 2P 蓝 / 3P 橙 / 4P 紫**。
  - 支持在桌面端直观执行：**切换/交换槽位**（如把 3P 调到 1P）、**踢出设备**、**锁定房间**（防止无关设备误扫进入）。
- **断线重连保号机制**
  - 基于手机端 `localStorage` 持久化的 `deviceId` 绑定槽位。
  - 手机切屏回微信或网络短暂抖动时进入断线宽限期（如 60s），重连后自动恢复原 1P~4P 槽位与昵称，避免游戏内玩家顺序混乱。
- **实时 Xbox 手柄透视预览**
  - 每张玩家卡片内嵌精简 Xbox 手柄矢量视图，实时高亮按键按压、双摇杆偏移轨迹、LT/RT 扳机力度条、游戏震动脉冲动画，并展示实时 RTT（ms）与连接状态。
- **扫码即连面板**
  - 自动枚举本机网卡并过滤常见虚拟网卡（如 WSL/Docker/VMware/TAP），优先选中局域网 Wi-Fi/以太网 IP。
  - 支持手动切换监听网卡与端口，展示大号高清二维码 + 局域网短链接（一键复制）。
- **驱动与环境自检**
  - 启动时自动检测 **ViGEmBus** 驱动服务状态；未安装或未启动时优雅降级为「预览模式」（UI 仍完整响应手机输入，不报错闪退），并给出驱动安装/启动引导。
  - 提供清晰的 Windows 防火墙端口放行指引。

### 4.2 手机扫码网页端

- **独立多点触控引擎**
  - 全面基于 **Pointer Events**，为每根手指按 `pointerId` 独立追踪摇杆、十字键与功能键，彻底隔离摇杆与按键区域，杜绝双指/四指操作串键与粘连。
  - 全局配置 `touch-action: none`、`user-select: none`、禁用长按菜单与双击缩放；失焦（`visibilitychange` / `blur`）时自动释放全部按键。
- **摇杆体验优化**
  - 支持 **固定摇杆** 与 **浮动摇杆（左侧区域随按随出）** 一键切换。
  - 支持可调 **死区（Deadzone）** 百分比与摇杆灵敏度。
  - 适配全面屏/刘海屏安全区（`env(safe-area-inset-*)`），兼顾边缘防误触与横屏全屏引导。
- **三套开箱即用布局预设**
  1. **标准 Xbox 布局**：完整双摇杆 + 十字键 + ABXY + LB/RB/LT/RT + View/Menu/Xbox 键。
  2. **派对简易布局**：面向《胡闹厨房》《糖豆人》《双人成行》等本地联机游戏——超大摇杆 + 超大 ABXY/冲刺键，隐藏冗余按键，零基础朋友也能秒上手。
  3. **动作 / 格斗布局**：大号八向十字键 + 放大化 ABXY 与肩键，适合横版过关与格斗游戏。
- **轻量自定义布局编辑器**
  - 手机端点击「编辑布局」即可拖动按键微调位置、调节全局/单键缩放与透明度。
  - 按预设独立持久化到 `localStorage`，支持一键恢复默认布局。
- **震动反馈适配**
  - Android 浏览器通过 `navigator.vibrate` 映射游戏大/小马达震动强度与节流防抖。
  - iOS Safari 因系统限制无网页震动 API，提供低干扰屏幕边缘脉冲视觉反馈。
  - 协议层面完整透传 `largeMotor` / `smallMotor`，供未来原生 App 直接驱动硬件马达。

---

## 5. 视觉与交互风格

- **整体调性**：Xbox 暗色磨砂美学（深炭黑背景 `#0D1117` / `#14181F` + 磨砂卡片层级 + Xbox 标志性活力绿 `#107C10` / `#22C55E`）。
- **玩家槽位配色**：1P 活力绿（`#22C55E`）、2P 科技蓝（`#3B82F6`）、3P 琥珀橙（`#F59E0B`）、4P 霓虹紫（`#A855F7`），双端（PC 卡片与手机手柄主题灯）保持一致。
- **交互原则**：大触控热区、清晰按压瞬时反馈、极低视觉噪声，保障游戏过程中余光可读。

---

## 6. 分阶段开发里程碑与验收标准

| 阶段 | 核心任务 | 验收标准 |
| :--- | :--- | :--- |
| **阶段一：工程骨架与协议定稿** | 初始化 npm workspaces Monorepo 与 Tauri v2 项目；编写 `docs/PROTOCOL.md` 与 `packages/protocol`（含二进制帧编解码与单元测试） | 目录结构清晰；前后端均可正常构建；协议编解码测试通过 |
| **阶段二：联机与虚拟手柄核心闭环（MVP）** | Rust `axum` 局域网服务与静态资源内嵌；房间/1P~4P 槽位管理、保号、换位、踢人、锁房；`vigem-rust` 虚拟 Xbox 360 手柄对接 + 无驱动预览降级；PC 端扫码弹窗与手柄实时透视面板；基础版手机网页手柄打通 | 手机扫码可连入；PC 端实时显示按键/摇杆/RTT；安装启用 ViGEmBus 后游戏可识别 1~4 个 Xbox 360 手柄；切后台重连不乱号 |
| **阶段三：触控手感与布局系统** | 独立 `Pointer Events` 多点触控引擎；固定/浮动摇杆与死区调节；三套布局预设切换；可视化自定义布局编辑器与本地持久化；双马达震动回传与 iOS/Android 横屏安全区适配 | iOS Safari 与 Android Chrome 多指同按不串键；三套布局可自由切换与编辑保存；Android 网页可接收游戏震动反馈 |
| **阶段四：打磨与打包发布** | ViGEmBus 一键引导与防火墙放行指引；系统托盘常驻与开机/关闭策略优化；图标与品牌视觉打磨；Windows 安装包打包与多人联机真机实测 | 生成轻量化 Windows 安装包；1~4 台手机同 Wi-Fi 实测常见本地联机游戏稳定低延迟 |

---

## 7. 本地开发环境基线

以下工具链已于 2026-12-28 在本机核验就绪：

| 组件 | 当前状态 / 版本 | 备注 |
| :--- | :--- | :--- |
| **Rust / Cargo** | `rustc 1.98.0` / `cargo 1.98.0` | 默认工具链 `stable-x86_64-pc-windows-msvc` |
| **Node.js / npm** | `v24.19.0` / `11.17.0` | 满足 Vite、React 与 Tauri CLI 要求 |
| **C++ 构建工具** | Visual Studio 2022 BuildTools | 已安装，可供 MSVC 编译 |
| **WebView2 Runtime** | `159.0.4402.78` | 已安装，Tauri v2 可直接复用 |
| **ViGEmBus 驱动** | 系统服务已存在（当前状态 `STOPPED`） | 待阶段二联调时检查/启动或验证预览降级流程 |
| **Git** | `2.56.1.windows.2` | 已安装 |

---

> 下一步：在编辑器中将 **`D:\GAME\SnapBox`** 设为当前工作区后，即可从 **阶段一：工程骨架与协议定稿** 正式开工。
