# SnapBox「手游化派对触控布局」产品与技术设计方案

> **适用仓库**：[EXPFAL/SnapBox](https://github.com/EXPFAL/SnapBox)  
> **建议落盘路径**：`D:\GAME\SnapBox\docs\MOBILE_PARTY_LAYOUT_DESIGN.md`  
> **文档状态**：设计定稿（待电脑端按里程碑开发）  
> **文档范围**：仅覆盖手机扫码网页端（`apps/controller`）的新布局引擎、交互规范、数据模型、可视化编辑器与测试标准；协议层与 PC 宿主保持零改动。

---

## 1. 背景、产品定位与核心设计原则

### 1.1 核心使用场景

SnapBox 的核心价值是让朋友聚会时无需额外购置多支实体手柄，扫码即玩电脑本地多人游戏。本布局方案主要服务**多人本地联机、操作轻松的派对与合作游戏**，并向下兼容主流 3D 动作探索游戏：

- **轻松派对 / 协作**：《胡闹厨房》《糖豆人》《胡闹搬家》《失落城堡》
- **双人 3D 合作**：《双人成行》《双影奇境》
- **物理搞笑 / 抓握互动**：《人类一败涂地》《猛兽派对》
- **扩展兼容（动作探索）**：《原神》《鸣潮》《黑神话：悟空》

### 1.2 核心用户痛点

聚会中大量好友是纯手游玩家（熟悉《原神》《鸣潮》《王者荣耀》《蛋仔派对》），从未或极少使用实体手柄。将传统 Xbox 布局直接搬到手机玻璃屏幕上，会产生三大天然门槛：

1. **握持姿势错位**：实体手柄依靠食指/中指按压顶部 `LT / LB / RT / RB`，而手游玩家习惯**双拇指**横屏握持，屏幕顶角的肩键/扳机难以自然触达。
2. **等大菱形 ABXY 缺乏层级与盲操锚点**：玻璃屏没有实体按键凸起，4 颗等大的菱形键既容易按偏，也让新手分不清哪颗是最高频的主动作。
3. **固定右下小摇杆转视角反直觉**：手游玩家旋转 3D 视角时，肌肉记忆是在**右侧空白屏幕区域直接划屏**，而不是去精准按住右下角某个小圆圈。

### 1.3 五大核心设计原则

1. **3 秒零门槛上手**：左半屏随按随出浮动摇杆 + 右半屏空白区划屏转视角 + 右下角拇指自然圆弧扇区按键，完全贴合手游肌肉记忆。
2. **看着 PC 屏幕盲操（Look-at-TV Ergonomics）**：不同于原生手游眼睛始终盯着手机屏，使用 SnapBox 时玩家 95% 的视线停留在电脑显示器上。因此默认精简第一环按键数量（3~4 颗卫星键），用超大主键建立空间锚点，配合外扩透明热区与差异化震动编码。
3. **零翻译成本（双语标识）**：布局几何学手游，但**默认保留 Xbox 键名与轻色标**（`A` 绿 / `B` 红 / `X` 蓝 / `Y` 黄 / 扳机银灰），并允许叠加 1~4 字动作语义副标签（如 `A · 跳跃`、`RT · 抓取`）。当游戏画面提示“按 B 互动”时无需大脑二次映射。
4. **骨架与映射彻底解耦（自定义一步到位）**：放弃将 `abxy` 打包为整体控件的限制，将手游布局中的每一个按键建模为完全独立的槽位，支持自由增删、拖动、换绑任意 Xbox 输入（含扳机、方向键、组合键）、按住锁定（Toggle）、按住拖动转视角（Aim-while-Hold）、多套自定义方案管理及 JSON/链接一键分享。
5. **零破坏向后兼容**：`packages/protocol`（固定 18 字节二进制输入帧 / 4 字节震动回传帧）与 `src-tauri` Rust 桌面端**完全无需修改**；原有 `standard` / `party` / `fighting` 经典预设及其 `localStorage` 数据无损保留迁移。

---

## 2. 空间布局规范与 4 套内置手游化模板

### 2.1 横屏分区与视觉层次

以主流横屏比例 `844 × 390`（`env(safe-area-inset-*)` 内侧的可操作 `.gamepad-canvas` 区域）为基准，坐标系采用左上角 `(0, 0)` 到右下角 `(100, 100)` 的百分比坐标：

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ [1P] 昵称 · 手游派对               ● 3ms             设置  布局  全屏   │ ← HUD 顶栏 (z:20)
├─────────────────────────────────────────────────────────────────────────┤
│                                [Back] [Start]                           │
│   [LT]    [LB]                                                [RB/D-Pad]│
│                                                                         │
│                                    ┆                                    │
│        ╭───────────╮               ┆   右侧空白区：划屏转视角           │
│        │  浮动左摇杆 │              ┆   (SwipeCameraZone, z:1)      (Y) │
│        │  (z:1/z:4) │              ┆   覆盖 x: 45%~100%, y: 0%~100%     │
│        │ 随按随出+跟随│             ┆                           (X)  (RT)│
│        ╰───────────╯               ┆                                    │
│                                    ┆                        (B)  ╭────╮ │ ← 右下扇形弧区
│    x: 0%~45%, y: 14%~100%          ┆                             │ A  │ │   极点 (86,74)
│    (上方留给 LT/LB)                ┆                             ╰────╯ │   (z:5)
└─────────────────────────────────────────────────────────────────────────┘
```

#### 分区规则说明

- **左半屏浮动摇杆区**（默认 `x: 0%~45%, y: 14%~100%`，`z-index: 1`）：底部 `86%` 高度全部响应左摇杆按下，顶部 `0%~14%` 与左上角避让辅助键。`floatingFollow: true` 保持圆心跟随，确保反向走位跟手。
- **右半屏空白划屏视角区**（默认 `x: 45%~100%, y: 0%~100%`，`z-index: 1`）：位于所有右侧按键的下方。手指点到按钮则触发按钮事件，点到任何空白处滑动则驱动 `Right Stick`。
- **右下角拇指自然圆弧扇区**（`z-index: 5`）：
  - 以超大主键圆心 `(86%, 74%)` 为极点。
  - 第一环 3~4 颗卫星键沿右手大拇指自然摆动极角 **`185° → 145° → 110° → 75°`**（以正右为 `0°`、顺时针向下为正的标准屏幕极角逆向向左上方展开，即左侧偏下 → 左上 → 正上 → 右上，形成约 **`110°` 弧线**）。
  - 在典型 `844 × 390` 横屏可操作画布（扣除 HUD 约 `844 × 336`）中，相邻按键圆心距保证 **≥ 72px**，避免双指/拇指滚动时误触邻键。

> [!TIP]
> 扇形极坐标仅供设计校验使用，最终存储和渲染均落为画布百分比坐标 `(x, y)`，确保任意长宽比手机（16:9 / 19.5:9 / 21:9）以及用户在编辑器内拖动时行为完全一致。

### 2.2 四档视觉尺寸层级（`SlotVisualTier`）

所有独立按钮槽位均归属于 4 档视觉尺寸层级之一（同时支持用户再叠加单槽位 `scale ∈ [0.65, 1.60]` 缩放）：

| 层级 (`tier`) | 视觉直径 | 隐形触控热区 | 默认按键震动 (`ButtonTapWeight`) | 适用角色 |
| :---: | :---: | :---: | :---: | :--- |
| `primary` | `82 × 82px` | `96 × 96px` | `heavy`（`13ms` / `22ms`） | 右下盲操空间锚点、最高频主动作 |
| `secondary` | `58 × 58px` | `70 × 70px` | `normal`（`9ms` / `15ms`） | 第一环高频卫星键、下放的 `RT/RB` 或双抓键 |
| `auxiliary` | `48 × 48px` | `60 × 60px` | `normal`（`9ms` / `15ms`） | 第二环扩展键、左手辅助键 `LT/LB` |
| `mini` | `38 × 38px` | `50 × 50px` | `tick`（`6ms` / `10ms`） | 系统键（`Back/Start/Guide`）、紧凑 D-Pad 列、`L3/R3` |

> [!NOTE]
> 隐形触控热区通过外层透明容器或 `::before` 负边距扩展实现，视觉上保持克制清爽、不显拥挤，但拇指边缘轻蹭也能准确触发。震动时长复用现有 `apps/controller/src/haptics.ts` 中 `TAP_DURATIONS`（表格展示 `light` / `medium` 两档）。

### 2.3 四套内置手游化预设精确坐标与默认配置

4 套内置预设均默认开启：**左浮动摇杆 + 圆心跟随**、**右空白区划屏转视角**。未列出的其余 Xbox 键以 `visible: false` 状态保留在预设中（或在编辑器点击「+ 添加按键」一键加入）。

#### ① `builtin:mobile_party` — 手游派对（默认推荐）

面向《糖豆人》《胡闹厨房》《猛兽派对》《胡闹搬家》等轻松联机游戏，强调“大跳跃/主交互 + 清晰四向副动作”。

| 槽位 ID | 默认绑定 | 默认标签 | 层级 (`tier`) | 坐标 `(x, y)` | `scale` | 特殊属性 |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `jump` | `button: A` | `跳跃` | `primary` | `(86, 74)` | `1.00` | 右下锚点 |
| `dash` | `button: B` | `冲刺` | `secondary` | `(72, 80)` | `1.00` | — |
| `interact` | `button: X` | `互动` | `secondary` | `(73, 58)` | `1.00` | — |
| `item` | `button: Y` | `道具` | `secondary` | `(83, 44)` | `1.00` | — |
| `grab_rt` | `trigger: RT` | `抓取` | `secondary` | `(93, 50)` | `1.00` | 下放右手扳机 |
| `lt_aux` | `trigger: LT` | `左手` | `auxiliary` | `(10, 24)` | `1.05` | 左上辅助区 |
| `lb_aux` | `button: LB` | `辅助` | `auxiliary` | `(22, 16)` | `1.00` | 左上辅助区 |
| `back` | `button: BACK` | `视角` | `mini` | `(44, 11)` | `0.95` | 顶部居中偏左 |
| `start` | `button: START` | `菜单` | `mini` | `(56, 11)` | `0.95` | 顶部居中偏右 |

#### ② `builtin:mobile_coop3d` — 双人 3D 合作

面向《双人成行》《双影奇境》等需要**频繁一边按技能/射击一边调镜头**的双人 3D 合作游戏。

| 槽位 ID | 默认绑定 | 默认标签 | 层级 (`tier`) | 坐标 `(x, y)` | `scale` | 特殊属性 |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `jump` | `button: A` | `跳跃` | `primary` | `(86, 74)` | `1.00` | 右下锚点 |
| `dash` | `button: X` | `冲刺` | `secondary` | `(72, 80)` | `1.00` | — |
| `interact` | `button: B` | `互动` | `secondary` | `(73, 58)` | `1.00` | 兼容互动/蹲伏 |
| `skill_rt` | `trigger: RT` | `技能` | `secondary` | `(84, 44)` | `1.00` | **`dragCamera: true`**（按住拖动兼顾瞄准） |
| `special` | `button: Y` | `特殊` | `secondary` | `(93, 52)` | `1.00` | — |
| `lt_aim` | `trigger: LT` | `瞄准` | `auxiliary` | `(11, 26)` | `1.05` | 左手按住瞄准 |
| `lb_aux` | `button: LB` | `副技` | `auxiliary` | `(23, 17)` | `1.00` | — |
| `rb_aux` | `button: RB` | `右辅` | `auxiliary` | `(92, 26)` | `1.00` | 右上补充 |
| `back` | `button: BACK` | `视角` | `mini` | `(44, 11)` | `0.95` | — |
| `start` | `button: START` | `菜单` | `mini` | `(56, 11)` | `0.95` | — |

#### ③ `builtin:mobile_physics` — 物理搞笑 / 双手抓握

面向《人类一败涂地》《猛兽派对》等需要**长时间按住 `LT / RT` 抓墙、搬人、拖拽物体**的游戏。

| 槽位 ID | 默认绑定 | 默认标签 | 层级 (`tier`) | 坐标 `(x, y)` | `scale` | 特殊属性 |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `grab_l` | `trigger: LT` | `左抓` | `secondary` | `(12, 28)` | `1.10` | 推荐用户按需开启 `toggle: true` |
| `jump` | `button: A` | `跳跃` | `primary` | `(86, 74)` | `1.00` | 右下锚点 |
| `grab_r` | `trigger: RT` | `右抓` | `secondary` | `(73, 60)` | `1.05` | 推荐用户按需开启 `toggle: true` |
| `punch` | `button: X` | `出拳` | `secondary` | `(72, 82)` | `1.00` | — |
| `headbutt` | `button: B` | `头槌` | `secondary` | `(84, 46)` | `1.00` | — |
| `lift` | `button: Y` | `举起` | `secondary` | `(93, 52)` | `1.00` | — |
| `back` | `button: BACK` | `复位` | `mini` | `(44, 11)` | `0.95` | — |
| `start` | `button: START` | `菜单` | `mini` | `(56, 11)` | `0.95` | — |

> [!NOTE]
> `toggle`（按住锁定）在 `builtin:mobile_physics` 中默认置为 `false` 以防新玩家误以为按键卡死；但在「预设说明」与编辑面板中提供一键启用引导，满足《人类一败涂地》长时间单手抓墙的省力需求。

#### ④ `builtin:mobile_arpg` — 动作探索（类《原神》《鸣潮》）

面向《黑神话：悟空》《原神》《鸣潮》等 3D ARPG，复刻玩家最熟悉的手游扇形技能盘与右上紧凑切人列。

| 槽位 ID | 默认绑定 | 默认标签 | 层级 (`tier`) | 坐标 `(x, y)` | `scale` | 特殊属性 |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `attack` | `button: X` | `普攻` | `primary` | `(86, 74)` | `1.00` | 右下普攻大键 |
| `dodge` | `button: B` | `闪避` | `secondary` | `(72, 80)` | `1.00` | — |
| `jump` | `button: A` | `跳跃` | `secondary` | `(73, 58)` | `1.00` | — |
| `skill` | `trigger: RT` | `战技` | `secondary` | `(83, 44)` | `1.00` | — |
| `burst` | `button: Y` | `大招` | `secondary` | `(93, 50)` | `1.00` | — |
| `dpad_up` | `button: DPAD_UP` | `上` | `mini` | `(94, 14)` | `0.95` | 右上仿切人紧凑列 |
| `dpad_right` | `button: DPAD_RIGHT` | `右` | `mini` | `(94, 23)` | `0.95` | 右上仿切人紧凑列 |
| `dpad_down` | `button: DPAD_DOWN` | `下` | `mini` | `(94, 32)` | `0.95` | 右上仿切人紧凑列 |
| `dpad_left` | `button: DPAD_LEFT` | `左` | `mini` | `(86, 23)` | `0.95` | 紧凑十字侧键（用户可拖拽排为竖列） |
| `lt_aim` | `trigger: LT` | `瞄准` | `auxiliary` | `(10, 22)` | `1.00` | **`dragCamera: true`** |
| `lb_aux` | `button: LB` | `锁敌` | `auxiliary` | `(22, 14)` | `1.00` | — |
| `rb_aux` | `button: RB` | `重击` | `auxiliary` | `(74, 34)` | `1.00` | 第二环上侧 |
| `back` | `button: BACK` | `地图` | `mini` | `(44, 11)` | `0.95` | — |
| `start` | `button: START` | `菜单` | `mini` | `(56, 11)` | `0.95` | — |

---

## 3. 空白区划屏转视角引擎 (`SwipeCameraEngine`) 工程规范

### 3.1 核心数学与物理管线

Xbox 虚拟手柄的右摇杆是**角速度输出**，而触屏划屏输入是**离散像素位移**。直接把 $\Delta x$ 除以常数映射会出现三大问题：① 60Hz 与 120Hz 屏幕体感分裂；② 小幅滑动被 PC 游戏内置右摇杆死区吞掉导致“划不动”；③ 手指按住停顿后浏览器停止派发 `pointermove`，镜头一直傻转。

为此设计独立纯计算引擎 `SwipeCameraEngine`（不依赖 React/DOM，可完整单测）：

```mermaid
flowchart LR
    A["PointerMove (dx, dy, dt)"] --> B["单指针独占 & 微抖动滤除 (0.6px)"]
    B --> C["瞬时像素速度 (px/ms)"]
    C --> D["时间无关 EMA 低通滤波 (tau=12ms)"]
    D --> E["非线性加速映射 & 死区补偿 (dc=0.14)"]
    E --> F["边缘持续转向 (可选 ±0.45)"]
    F --> G["rAF 停手衰减心跳 (grace=22ms)"]
    G --> H["TouchInputAggregator.setStick('right')"]
```

#### 分步公式规范

1. **输入采集与钳制**：
   - 仅接受当前独占的 `activePointerId`（其余手指落入视角区时直接忽略，避免双指乱跳）。
   - 时间间隔钳制：$dt = \text{clamp}(t_{\text{now}} - t_{\text{lastMove}}, 4, 50)$（单位 `ms`）。
   - 微抖动门槛：若 $\sqrt{\Delta x^2 + \Delta y^2} < 0.6\text{px}$，将本帧原始速度视为 `(0, 0)`，但仍更新时间戳。

2. **瞬时像素速度（屏幕坐标 → 游戏视角坐标）**：
   $$v_{x,\text{raw}} = \frac{\Delta x}{dt}, \qquad v_{y,\text{raw}} = \frac{\text{invertY} ? \Delta y : -\Delta y}{dt}$$
   （单位：`px/ms`；上划屏幕默认 $\Delta y < 0$，经取反后输出正向 $r_y > 0$，与 `touchEngine.ts` 的 Xbox Y 轴正向上保持一致。）

3. **时间无关 EMA 低通滤波**：
   消除 60Hz（`16.6ms`）与 120Hz（`8.3ms`）屏幕的平滑度差异，时间常数默认 $\tau_{\text{smooth}} = 12\text{ms}$：
   $$\alpha = 1 - e^{-dt / \tau_{\text{smooth}}}$$
   $$\vec{v}_{\text{smooth}} \leftarrow \vec{v}_{\text{smooth}} + \alpha \cdot (\vec{v}_{\text{raw}} - \vec{v}_{\text{smooth}})$$

4. **非线性速度曲线与 PC 游戏死区补偿**：
   - 基准满速：`refSpeed = 1.35 / sensitivity`（`sensitivity ∈ [0.4, 2.5]`，默认 `1.0`）。
   - 归一化速度模长：$m = \frac{\|\vec{v}_{\text{smooth}}\|}{\text{refSpeed}}$。若 $m < 0.015$，直接输出 `(0, 0)`。
   - 加速指数 $\gamma \in [0.6, 1.3]$（默认 `0.82`），游戏死区补偿 $d_c \in [0, 0.30]$（默认 `0.14`）：
     $$\text{curved} = \min(1, m^{\gamma})$$
     $$\text{outMag} = d_c + (1 - d_c) \cdot \text{curved}$$
     $$(r_x, r_y) = \frac{\vec{v}_{\text{smooth}}}{\|\vec{v}_{\text{smooth}}\|} \cdot \text{outMag}$$

> [!IMPORTANT]
> **为什么必须加入 `gameDeadzoneComp`（死区补偿）？**  
> 几乎所有 3D PC 游戏（如《双人成行》《原神》《黑神话》）都内置了 `0.10 ~ 0.18` 的硬件摇杆防漂移死区。如果不把非零划屏速度抬升到死区之上，玩家轻划屏幕微调准星时会感到明显的“粘滞发肉”或完全没反应。

5. **停手自动归零（rAF Decay Heartbeat）**：
   - 宽限期 `stopGraceMs = 22ms`（足以覆盖 60Hz 下两帧之间的正常空白，防止手指匀速划动时镜头一顿一顿）。
   - 当 `now - lastMoveMs > stopGraceMs` 时，在 `requestAnimationFrame` 心跳中按帧耗时 `frameDt` 执行指数衰减：
     $$\vec{r} \leftarrow \vec{r} \cdot e^{-\text{frameDt} / 22}$$
   - 当 $\|\vec{r}\| < 0.02$ 时强制归零 `(0, 0)` 并取消 rAF 循环，做到静默时零 CPU/电量消耗。
   - **硬归零时机**：`pointerup`、`pointercancel`、`document.visibilitychange`（切后台）、`window.blur` 时立即将速度与输出同时置零并停止 rAF。

### 3.2 进阶交互机制

#### 1. 边缘持续转向（Edge-Hold Turn）

- 默认温和开启（`edgeHoldTurn: true`），用于手机横屏宽度有限时一次划动完成 180°/360° 转身。
- 当 `activePointerId` 处于拖动状态且**本次手势曾发生过 ≥ `8px` 有效位移**后，如果指尖停留在画布左右边缘 `edgeZonePx = 22px` 内，引擎跳过停手衰减，输出柔和的恒定横向转向（默认 `edgeTurnSpeed = 0.45`，左边缘输出 `-0.45`，右边缘输出 `+0.45`）。
- 手指移出边缘区或抬起时立即恢复衰减/归零。

#### 2. 按键拖动兼顾视角（Aim-while-Hold / `dragCamera`）

解决双拇指在《双人成行》《原神》等场景无法“按住蓄力/射击 + 转视角”的经典难题。只要某槽位开启 `dragCamera: true`，该指针按以下状态机运行：

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ButtonPressed: "pointerdown 命中 dragCamera 槽位"
    ButtonPressed --> Idle: "pointerup / pointercancel (释放按键)"
    ButtonPressed --> ButtonHeldAndSteeringCamera: "拖动位移 > 10px 且 right 摇杆空闲"
    ButtonPressed --> ButtonHeldOnly: "拖动位移 > 10px 但已有其他视角指针"
    ButtonHeldAndSteeringCamera --> ButtonHeldAndSteeringCamera: "pointermove 持续更新 right 摇杆"
    ButtonHeldAndSteeringCamera --> Idle: "pointerup / cancel (同步释放按键与 right 摇杆)"
    ButtonHeldOnly --> Idle: "pointerup / cancel (释放按键)"
```

> [!NOTE]
> `TouchInputAggregator` 本身按 `pointerId` 分表管理 `buttonsByPointer`、`triggersByPointer` 和 `sticks.right`，因此天然支持**同一个 `pointerId` 同时持有按钮/扳机和右摇杆**，并在 `releasePointer(pointerId)` 时原子性地一并释放，绝不会产生按键或视角粘连。

### 3.3 DOM 层级与触控防穿透规范（`z-index`）

严格对齐现有 `apps/controller/src/styles.css` 的层叠上下文：

| `z-index` | 元素 / 图层 | 交互与穿透策略 |
| :---: | :--- | :--- |
| `1` | `.floating-stick-zone`（左侧）/ `.swipe-camera-zone`（右侧） | `touch-action: none`；互不重叠（以 `leftStick.zoneWidthPct` 如 `45%` 为分界线） |
| `4` | `.floating-ghost` / `.floating-ring-wrap` / `.swipe-halo` | `pointer-events: none`；纯粹的视觉引导与指尖反馈光晕 |
| `5` | `.ctrl-anchor`（独立按钮槽位，含外扩热区） | `touch-action: none`；按下后 `stopPropagation()` + `setPointerCapture()`，阻断下层划屏区 |
| `15` | `.ctrl-anchor.is-editing` / `.snap-guide` / `.zone-divider` | 编辑态拖动锚点；参考线与分区线设为 `pointer-events: none` |
| `20` | `.hud-bar` | 顶部纤薄 HUD 条（玩家灯、昵称、RTT、设置/布局/全屏） |
| `30` | `.slot-inspector` / `.editor-bar` / `.drawer-backdrop` | 编辑器属性栏、方案管理弹窗与设置抽屉 |

---

## 4. 一步到位的自定义数据模型与 v1 → v2 迁移规范

### 4.1 完整 TypeScript 接口定义（`apps/controller/src/mobileLayouts.ts`）

以下接口可直接用于电脑端实现：

```ts
import type { ButtonMaskKey } from '@snapbox/protocol';
import type { ControlId, PresetLayoutConfig, StickMode } from './layouts';
import type { ButtonHapticsMode } from './haptics';

/** 布局渲染引擎类型：经典 Xbox 固定组件 vs 手游全自由槽位画布 */
export type LayoutEngineKind = 'classic' | 'mobile_hud';

/** 任意槽位可绑定的 Xbox 输入目标（完全解耦几何与按键） */
export type XboxInputTarget =
  | { kind: 'button'; button: ButtonMaskKey }
  | { kind: 'trigger'; side: 'left' | 'right' }
  | { kind: 'combo'; buttons: ButtonMaskKey[]; triggers?: Array<'left' | 'right'> };

export type SlotVisualTier = 'primary' | 'secondary' | 'auxiliary' | 'mini';

export type SlotLabelMode = 'dual' | 'xbox_only' | 'label_only';

export type SlotAccentStyle = 'xbox' | 'player' | 'neutral';

/** 单个可独立摆放、编辑、换绑的触控槽位 */
export interface CustomButtonSlot {
  /** 槽位唯一 ID（如 "jump" 或 "slot_k9a2"） */
  id: string;
  /** 中心点 X，画布宽度百分比 [5, 95] */
  x: number;
  /** 中心点 Y，画布高度百分比 [5, 95] */
  y: number;
  /** 视觉尺寸档位 */
  tier: SlotVisualTier;
  /** 额外缩放系数 [0.65, 1.60] */
  scale: number;
  /** 是否在游玩态显示 */
  visible: boolean;
  /** 绑定的 Xbox 输出目标 */
  binding: XboxInputTarget;
  /** 可选语义副标签（建议 1~4 个汉字，如 "跳跃"、"抓取"） */
  label?: string;
  /** 色标风格：Xbox 经典色 / 玩家槽位主题色 / 中性灰白 */
  accent?: SlotAccentStyle;
  /** 是否为按住锁定模式（点一下按下锁定，再点一下松开） */
  toggle?: boolean;
  /** 按下后拖动超过阈值时是否兼顾接管右摇杆转视角 */
  dragCamera?: boolean;
}

/** 空白区划屏转视角引擎参数 */
export interface SwipeCameraConfig {
  enabled: boolean;
  /** 灵敏度 [0.4, 2.5]，默认 1.0 */
  sensitivity: number;
  /** 加速曲线指数 [0.6, 1.3]，默认 0.82（越小轻划越灵） */
  accelerationGamma: number;
  /** PC 游戏内置死区补偿 [0, 0.30]，默认 0.14 */
  gameDeadzoneComp: number;
  /** 是否反转 Y 轴 */
  invertY: boolean;
  /** 停手衰减时间常数（ms），范围 [10, 60]，默认 22 */
  stopDecayMs: number;
  /** 是否开启边缘持续转向 */
  edgeHoldTurn: boolean;
  /** 边缘持续转向速度 [0.2, 0.8]，默认 0.45 */
  edgeTurnSpeed: number;
  /** 划屏区域是否显示微弱指尖光晕 */
  showSwipeHalo: boolean;
}

/** 手游布局中的左摇杆扩展配置 */
export interface LeftStickConfig {
  mode: StickMode;
  floatingFollow: boolean;
  /** 左半屏摇杆激活区宽度百分比 [30, 55]，默认 45 */
  zoneWidthPct: number;
  /** 静置时幽灵圆圈/固定摇杆圆心坐标 */
  anchorX: number;
  anchorY: number;
  /** 摇杆行程（px） */
  travel: number;
  scale: number;
  /** 是否在推满外圈时自动触发 L3 冲刺（或配合锁跑提示） */
  outerRimSprintL3: boolean;
}

/** 一套完整、可独立保存和分享的手游化布局方案 */
export interface MobileHudProfile {
  /** 内置以 "builtin:" 开头；用户自定义以 "user:" 开头 */
  id: string;
  name: string;
  description: string;
  isBuiltin: boolean;
  /** 基于哪个内置模板派生（用于“还原默认”） */
  baseBuiltinId?: string;
  labelMode: SlotLabelMode;
  leftStick: LeftStickConfig;
  swipeCamera: SwipeCameraConfig;
  slots: CustomButtonSlot[];
  updatedAt: number;
}

/** 扩展后的 ControllerSettings（schemaVersion: 2） */
export interface ControllerSettingsV2 {
  schemaVersion: 2;
  /** 当前启用的引擎模式 */
  activeEngine: LayoutEngineKind;
  /** 经典模式当前预设（保留老逻辑） */
  activePreset: 'standard' | 'party' | 'fighting';
  /** 手游模式当前选中的方案 ID（内置或用户自定义） */
  activeMobileProfileId: string;
  /** 全局手感与视觉参数（与现有字段完全一致） */
  stickMode: StickMode;
  floatingFollow: boolean;
  stickTravel: number;
  deadzone: number;
  sensitivity: number;
  globalOpacity: number;
  hapticsEnabled: boolean;
  buttonHaptics: ButtonHapticsMode;
  visualRumbleEnabled: boolean;
  /** 经典预设的自定义坐标覆盖 */
  customLayouts: Partial<Record<'standard' | 'party' | 'fighting', PresetLayoutConfig>>;
  /** 手游布局的自定义修改覆盖（包含对内置方案的微调及用户新建方案） */
  mobileProfiles: Record<string, MobileHudProfile>;
}
```

### 4.2 存储与 v1 → v2 无损迁移规则

1. **存储键策略**：沿用 `SETTINGS_STORAGE_KEY = 'snapbox_controller_settings_v1'`（或读写兼容：先读 `v2` 键 `snapbox_controller_settings_v2`，若不存在则回退读取 `snapbox_controller_settings_v1` 并就地升级）。推荐**保留单一读写入口 `loadControllerSettings` 并用 `schemaVersion` 区分**：
   - 若读取到的 JSON 没有 `schemaVersion` 或 `schemaVersion === 1`：
     - 完整保留 `activePreset`、`stickMode`、`floatingFollow`、`stickTravel`、`deadzone`、`sensitivity`、`globalOpacity`、`hapticsEnabled`、`buttonHaptics`、`visualRumbleEnabled` 及 `customLayouts`。
     - 默认设置 `schemaVersion: 2`、`activeEngine: 'classic'`（避免老用户升级后界面突然剧变）、`activeMobileProfileId: 'builtin:mobile_party'`、`mobileProfiles: {}`。
     - 新用户（`localStorage` 为空）默认可将 `activeEngine` 设为 `'mobile_hud'` 或在首次打开时展示「手游派对 / 经典 Xbox」双卡片引导（二选一，建议新设备默认展示简洁选择浮层或直接默认 `mobile_hud`）。
2. **字段白名单与范围钳制**：
   - `x, y ∈ [5, 95]`、`scale ∈ [0.65, 1.60]`、`zoneWidthPct ∈ [30, 55]`、`sensitivity ∈ [0.4, 2.5]`、`accelerationGamma ∈ [0.6, 1.3]`、`gameDeadzoneComp ∈ [0, 0.30]`、`stopDecayMs ∈ [10, 60]`、`edgeTurnSpeed ∈ [0.2, 0.8]`、`label` 截断为最多 `4` 个字符（按 `[...str].slice(0, 4).join('')` 处理 emoji/中文安全）。
   - `binding` 必须通过 `ButtonMaskKey` 白名单校验；`combo.buttons` 至少包含 1 个有效键且去重，上限 4 个键。
   - **脏 JSON 降级**：任何解析异常或类型不匹配时回退至默认安全配置，绝不白屏崩溃。

### 4.3 聚会布局分享编码格式（JSON / Base64Url Share Payload）

方便朋友聚会时一个人调好某款游戏的键位，直接微信发给其他人导入：

```json
{
  "snapboxProfileVersion": 1,
  "profile": {
    "id": "user:party_gangbeasts",
    "name": "猛兽派对-抓握版",
    "description": "双手抓握+右下大跳跃",
    "isBuiltin": false,
    "baseBuiltinId": "builtin:mobile_physics",
    "labelMode": "dual",
    "leftStick": {
      "mode": "floating",
      "floatingFollow": true,
      "zoneWidthPct": 45,
      "anchorX": 18,
      "anchorY": 64,
      "travel": 54,
      "scale": 1.0,
      "outerRimSprintL3": false
    },
    "swipeCamera": {
      "enabled": true,
      "sensitivity": 1.1,
      "accelerationGamma": 0.82,
      "gameDeadzoneComp": 0.14,
      "invertY": false,
      "stopDecayMs": 22,
      "edgeHoldTurn": true,
      "edgeTurnSpeed": 0.45,
      "showSwipeHalo": true
    },
    "slots": [
      {
        "id": "jump",
        "x": 86,
        "y": 74,
        "tier": "primary",
        "scale": 1.0,
        "visible": true,
        "binding": { "kind": "button", "button": "A" },
        "label": "跳跃",
        "accent": "xbox"
      }
    ],
    "updatedAt": 1766900000000
  }
}
```

#### 导入校验与 URL / 未来局域网扩展点

- **严格校验**：校验 `snapboxProfileVersion === 1`、`profile.slots` 长度 `∈ [1, 24]`、每个槽位 `id` 唯一、经与 `localStorage` 相同的 `sanitizeMobileProfile()` 白名单清洗。
- **URL 分享（Base64Url）**：对精简 JSON 执行 UTF-8 编码 → Base64Url（替换 `+ / =` 为 `- _ 空`），生成 `http://<PC_IP>:<PORT>/?profile=<payload>`。手机打开页面时若检测到 `?profile=` 参数，弹窗提示「发现分享布局『xxx』，是否导入并启用？」，确认后存入 `mobileProfiles`（重名时自动追加后缀 `(导入)` 并生成新 `user:` ID）。
- **未来协议扩展预留**：当前不修改 `packages/protocol`，后续如需要“房主在 PC 桌面端一键向全员推送本局推荐布局”，可在既有 JSON 信令通道新增可选消息 `layout_suggestion`（不破坏二进制 18 字节输入帧）。

---

## 5. 移动端横屏「全功能可视化编辑器」交互设计

### 5.1 画布直操体验

1. **对齐辅助系统**：
   - 可选 **2% 网格吸附**（顶部开关「网格吸附」）。
   - **中心线参考线（Snap Guides）**：拖动槽位时，若与画布中线或任意其他可见槽位的 `x / y` 差值 `< 1.5%`，自动吸附并亮起细虚线，横屏排版极易整齐。
2. **热区分界可视化**：
   - 编辑态用垂直虚线标出 `leftStick.zoneWidthPct`（默认 `45%`），左右标注极简水印「左浮动摇杆区」/「右划屏视角区」。玩家可在分界线顶部把手处左右拖动，直接调整左摇杆与右视角的屏宽占比。
3. **智能避让悬浮栏（Smart Dock）**：
   - 选中槽位位于下半屏（`y >= 50`）时，简洁属性条停靠在画布**顶部**；
   - 选中槽位位于上半屏（`y < 50`）时，属性条自动停靠在画布**底部**；
   - 保证正在拖拽和调试的按钮永远不被 UI 遮挡。

### 5.2 单槽位检查器（Slot Inspector）完整功能

点击任意槽位后展开轻量悬浮抽屉/折叠条，覆盖“一步到位”的全部编辑维度：

| 模块 | 交互控件 | 行为说明 |
| :--- | :--- | :--- |
| **一键换绑** | 紧凑 4 行迷你 Xbox 键位网格 | 第 1 行：`A / B / X / Y`<br>第 2 行：`LT / LB / RB / RT`<br>第 3 行：`↑ / ↓ / ← / →`<br>第 4 行：`Start / Back / L3 / R3 / Guide`<br>右上角开关「**组合键模式**」：开启后可多选最多 4 个按键/扳机组成 `combo` |
| **语义标签** | 文本框（≤4 字）+ 快捷胶囊 | 预设高频派对词胶囊：`跳跃` / `冲刺` / `抓取` / `互动` / `攻击` / `技能` / `扔出` / `瞄准` / `蹲下` / `举起`（点击即填） |
| **视觉样式** | 4 档尺寸 + 缩放滑块 + 色标 | `primary / secondary / auxiliary / mini` 一键切换；`scale` `0.65x ~ 1.60x`；色标切换 `Xbox 色 / 玩家色 / 中性` |
| **高阶开关** | Toggle + DragCamera | **按住锁定（Toggle）**：单击锁住持续输出（如抓墙/奔跑），再点释放<br>**拖动转视角（Aim-while-Hold）**：按下拖动超过 `10px` 时同步接管右摇杆 |
| **槽位管理** | 操作按钮组 | **`+ 添加按键`**（智能在右半屏空闲处生成，并优先默认绑定当前方案尚未使用的键）、**复制**、**隐藏 / 删除**；已隐藏按键在底/顶栏以 `+ 键名` 胶囊列出以便一键恢复 |

### 5.3 方案管理（Profile Manager）

在编辑器顶栏左侧与「设置抽屉」均可呼出方案管理面板：

- **新建空白方案**：仅保留基础左摇杆、划屏视角、`Start / Back` 与 1 颗主键，方便重度玩家从零搭建。
- **从当前另存为**：将当前内置模板修改后固化为独立 `user:` 方案，不污染原模板。
- **重命名 / 删除 / 还原内置默认**：内置方案只显示「还原默认」，用户方案显示「重命名 / 删除」。
- **导入 / 导出**：一键「复制方案 JSON」至剪贴板、「生成分享链接」、或打开粘贴框导入他人的 JSON / 分享链接。

---

## 6. 视觉与触觉反馈设计规范

### 6.1 视觉语言（延续 SnapBox 暗色磨砂美学）

完全复用 `apps/controller/src/styles.css` 已有视觉变量：

- 画布背景：`--bg-deep: #06080c`、`--bg: #0a0e14`、顶部玩家主题氛围径向光晕 `--player-color`（1P `#22C55E` / 2P `#3B82F6` / 3P `#F59E0B` / 4P `#A855F7`）。
- **槽位三态视觉规范**：
  - **常态**：半透明磨砂深色圆盘，细边框按 `accent` 染色（`xbox` 轻色标：`A #22C55E`、`B #EF4444`、`X #3B82F6`、`Y #F59E0B`，扳机/肩键银灰 `#CBD5E1`；`player` 使用 `var(--player-color)`；`neutral` 使用 `rgba(255,255,255,0.22)`），整体受 `--global-opacity` 控制。
  - **按下态（`.is-down`）**：`scale(0.92)` 瞬时压下反馈，背景切换为高饱和高亮渐变，外扩柔和光晕 `box-shadow: 0 0 20px ...`。
  - **Toggle 锁定态（`.is-latched`）**：即使手指已离开屏幕，仍保留双层脉冲呼吸外环（`animation: pulse-ring 1.2s ease-in-out infinite`）并在右上角叠加微型圆点/锁图标 `●`，一眼识别“当前正在自动按住”，避免误以为卡键。
  - **`dragCamera` 提示态**：开启了 `dragCamera` 的槽位在按钮外圈边缘增加极淡的双向微弧标记，按下并进入视角拖动状态时亮起。

### 6.2 双语标签排版规则（`SlotLabelMode`）

- **`dual`（默认 · 双语）**：
  - 居中大号粗体显示 **Xbox 键名**（如 `A`、`RT`、`X`，`primary` 约 `22px`、`secondary` `15px`、`mini` `11px`）。
  - 正下方小号副字显示 **动作语义**（如 `跳跃`、`抓取`，`10px`，透明度 `0.78`）。
  - 若是 `combo` 组合键，主文字自动显示 `A+B`（超长时优先显示用户自定义 `label` 或紧凑缩写 `CMB`）。
- **`xbox_only`（纯 Xbox 键）**：仅显示大号键名，居中排布，适合熟悉手柄的老手。
- **`label_only`（纯动作名）**：仅显示语义动作词（若未填 `label` 则回退显示键名），适合极简聚会破冰。

### 6.3 差异化触觉反馈（复用 `HapticsController`）

直接调用现有 `connection.triggerButtonTap(weight)`，**零新增原生接口**，严格遵守 `haptics.ts` 中“游戏马达震动活跃窗口内自动抑制 UI 微震动”的既有保护逻辑：

| 操作事件 | 映射权重 (`ButtonTapWeight`) | `light` / `medium` 时长 | 盲操价值 |
| :--- | :---: | :---: | :--- |
| 按下 `primary` 主键 | `heavy` | `13ms` / `22ms` | 不看屏幕即可确认摸中了中心锚点 |
| 按下 `secondary` / `auxiliary` 键 | `normal` | `9ms` / `15ms` | 清晰区分主键与卫星键 |
| 按下 `mini` 键 / D-Pad 方向切换 | `tick` | `6ms` / `10ms` | 轻脆确认 |
| 触发/解除 Toggle 锁定 | `tick`（切换边缘） | `6ms` / `10ms` | 提示状态已锁存或解除 |
| 左摇杆推满外圈（`hitRim` / L3 冲刺触发） | `tick` | `6ms` / `10ms` | 沿用现有 `rimLatchedRef` 防抖 |

### 6.4 划屏视角视觉引导与反馈

- **首次引导水印**：在用户进入 `mobile_hud` 模式且前 3 秒内未划动时，右半屏中央显示低对比度半透明提示（如 `滑动空白处转动视角` + 轻微左右箭头图标），发生第一次有效划屏后自动淡出并在当前会话不再打扰。
- **低干扰指尖光晕（`showSwipeHalo`）**：仅使用 GPU 合成属性 `transform: translate3d(x, y, 0)` 和 `opacity` 绘制轻柔小圆光环（禁止触发 layout reflow），跟随划屏手指并随速度略微拉伸，松手 `120ms` 淡出。受 `globalOpacity` 控制，绝不喧宾夺主。

---

## 7. 基于 EXPFAL/SnapBox 仓库的模块改造清单

### 7.1 零改动确认

以下模块**不需要任何改动**，手游布局输出与实体 Xbox 360 手柄完全等价：

- `packages/protocol/`（协议版本、18 字节二进制输入帧 `encodeInputFrame`、4 字节震动回传帧 `decodeRumbleFrame`、信令类型）
- `src-tauri/`（Rust `axum` 服务、房间槽位管理、`vigem-rust` 虚拟手柄对接）
- `apps/desktop/`（PC 桌面端卡片与手柄实时透视面板——自动实时响应手游布局发出的输入）

### 7.2 新增文件规划

| 新增文件路径 | 职责边界 |
| :--- | :--- |
| `apps/controller/src/mobileLayouts.ts` | 定义 `MobileHudProfile` / `CustomButtonSlot` / `SwipeCameraConfig` 等 v2 类型；内置 4 套模板（`mobile_party` / `mobile_coop3d` / `mobile_physics` / `mobile_arpg`）；`sanitizeMobileProfile` 白名单校验、导入导出 JSON/Base64Url 编解码、槽位增删改/智能找空位工具函数 |
| `apps/controller/src/swipeCamera.ts` | 纯 TS 物理引擎 `SwipeCameraEngine`（独立于 React），实现单指针独占、抖动过滤、时间无关 EMA 平滑、非线性加速与死区补偿、边缘持续转向、rAF 停手衰减心跳及硬归零 |
| `apps/controller/src/components/MobileHudCanvas.tsx` | 手游化布局游玩画布：左半屏浮动/固定摇杆（含可选外圈自动 `L3`）、右半屏划屏视角层与指尖光晕、按槽位渲染独立圆形按钮（支持 `toggle`、`dragCamera`、`combo`、双语标签） |
| `apps/controller/src/components/SlotEditorOverlay.tsx` | 移动端横屏全功能编辑器覆盖层：2% 网格与 `1.5%` 参考吸附线、左右热区分界拖动把手、智能避让单槽位检查器（4 行迷你 Xbox 键位网格 + 派对词胶囊 + 样式/开关）、方案管理与 JSON 分享弹窗 |

### 7.3 现有文件修改规划

| 现有文件 | 对应现有符号 | 精确改造点 |
| :--- | :--- | :--- |
| `apps/controller/src/layouts.ts` | `ControllerSettings`、`SETTINGS_STORAGE_KEY`、`createDefaultSettings`、`loadControllerSettings`、`saveControllerSettings` | 扩展 `schemaVersion: 2`、`activeEngine`、`activeMobileProfileId`、`mobileProfiles`；实现 v1 → v2 无损迁移与范围钳制，确保原有 `standard` / `party` / `fighting` 导出签名与测试 100% 兼容 |
| `apps/controller/src/touchEngine.ts` | `TouchInputAggregator`（`setButton` / `setTrigger` / `setStick` / `releasePointer` / `resetAll` / `getState`） | 1. 增加独立 **Toggle 锁定态层**（如 `latchedButtons` bitmask 与 `latchedTriggers`），`getState()` 输出按位 OR / 取最大值合并，`resetAll()` 强制清空所有锁存态；<br>2. 新增 `setBinding(pointerId, target)` / `toggleBinding(slotId, target)` 辅助方法，支持 `combo` 多键同时置位；<br>3. 确保单 `pointerId` 同时挂按钮/扳机与 `sticks.right` 时，`releasePointer(pointerId)` 会原子释放二者 |
| `apps/controller/src/App.tsx` | `App`、`handleChangeSettings`、`handlePatchSettings` | 根据 `settings.activeEngine` 分发渲染 `GamepadCanvas` 或 `MobileHudCanvas`；共享 `SettingsDrawer` 与 URL `?profile=` 启动检测导入弹窗 |
| `apps/controller/src/components/GamepadCanvas.tsx` | 顶部 HUD 条、`visibilitychange` / `blur` 清零逻辑 | 抽离公共 `HudBar` 组件（玩家灯、昵称、当前预设/方案名、RTT、设置/布局/重连/全屏），避免在 `MobileHudCanvas` 重复实现 |
| `apps/controller/src/components/SettingsDrawer.tsx` | `SettingsDrawer`、`.preset-grid` | 增加「经典 Xbox / 手游派对」引擎切换分组；在手游模式下展示 4 套内置模板 + 用户方案卡片、划屏视角参数滑块（灵敏度 / 死区补偿 / 加速 / Y 轴反转 / 边缘转向 / 光晕）、标签模式切换（`dual / xbox_only / label_only`）、左摇杆外圈冲刺 `L3` 开关与「方案管理 / 分享」入口 |
| `apps/controller/src/styles.css` | `.gamepad-canvas`、`.ctrl-anchor`、`.pad-btn`、`.floating-stick-zone` | 新增 `.swipe-camera-zone`、`.swipe-halo`、`.slot-tier-{primary,secondary,auxiliary,mini}`、外扩热区、`.is-latched` 脉冲呼吸环、`.slot-label-dual` 双语排版、`.snap-guide`、`.zone-divider` 与 `.slot-inspector` 横屏自适应样式 |

### 7.4 推荐分阶段开发顺序

- **Milestone 1（核心引擎与默认模板闭环）**：完成 `mobileLayouts.ts`（含 4 套内置模板）→ `swipeCamera.ts` → `touchEngine.ts`（Toggle / combo / 双绑定释放）→ `MobileHudCanvas.tsx` + `HudBar` 抽离 → `App.tsx` 切换 → 基础单元测试。*交付效果：手机扫码即可流畅用「手游派对」默认布局打游戏。*
- **Milestone 2（完整可视化编辑器一步到位）**：完成 `SlotEditorOverlay.tsx`（网格/参考线吸附、热区分界调整、智能避让属性条、4 行键位换绑网格、组合键、派对词胶囊、`+ 添加/复制/隐藏/恢复`）→ `SettingsDrawer.tsx` 扩展。*交付效果：玩家无需改代码，在手机横屏即可自由打造任意游戏的专属布局。*
- **Milestone 3（方案管理、分享与真机打磨）**：完成多方案另存/重命名/删除、JSON 导入导出与 `?profile=` 链接分享、iOS/Android 横屏边缘防误触与触觉手感标定、联机实测微调参数。

---

## 8. 单元测试与真机验收清单

### 8.1 自动化单元测试用例规划（对齐 `apps/controller/tests/controller.test.ts` Vitest 风格）

#### A. `SwipeCameraEngine`（新增 `apps/controller/tests/swipeCamera.test.ts`）

- [ ] **抖动过滤**：位移 `< 0.6px` 的连续微小噪声输出恒为 `(0, 0)`。
- [ ] **时间无关平滑一致性**：以相同像素速度分别按 `60Hz (dt=16.67ms)` 和 `120Hz (dt=8.33ms)` 喂入 200ms，终态输出误差 `< 0.03`。
- [ ] **死区补偿验证**：小幅稳定慢划时，一旦归一化模长 `>= 0.015`，输出向量模长严格 `>= gameDeadzoneComp`（如 `0.14`）。
- [ ] **Y 轴反转**：`invertY: false` 时上划（`dy < 0`）输出 `ry > 0`；`invertY: true` 时输出 `ry < 0`。
- [ ] **停手自动归零**：模拟最后一次 `pointermove` 后停止推送，经过 `stopGraceMs (22ms)` 进入指数衰减，在 `<= 120ms`（核心大头 `60ms` 内降至低幅）收敛并触发 `0, 0` 归零回调。
- [ ] **松手硬归零**：调用 `endPointer()` 或 `reset()` 时不等待衰减，同步返回 `(0, 0)`。
- [ ] **边缘持续转向**：有效划动 `>= 8px` 后停留在左/右 `22px` 边缘内，停手超过 `stopGraceMs` 仍保持 `±edgeTurnSpeed`；移出边缘或松手后立即停止。
- [ ] **多指隔离**：第二个 `pointerId` 调用 `movePointer` 时被忽略，不破坏当前视角指针状态。

#### B. `TouchInputAggregator`（扩展 `apps/controller/tests/controller.test.ts`）

- [ ] **Toggle 锁存与强制清锁**：切换锁定后 `releasePointer` 仍保持该按键/扳机输出；再次 Toggle 解除；切后台调用 `resetAll()` 强制清零所有锁存态。
- [ ] **`combo` 多键触发**：同时置位多个按钮与扳机，松开单个指针时全部关联输入准确释放且不影响其他指针正按着的同键。
- [ ] **`dragCamera` 单指针双持有**：同一 `pointerId` 同时绑定 `button`（或 `trigger`）和 `sticks.right`，调用 `releasePointer(pointerId)` 时二者原子性同时归零。
- [ ] **三指并发零串键**：左摇杆（`p1`）+ 右下按键（`p2`）+ 划屏视角（`p3`）同时操作并乱序抬起，各自通道完全独立无粘连。

#### C. `mobileLayouts` & 持久化迁移（扩展测试）

- [ ] **v1 → v2 无损迁移**：读取现有 `v1` JSON（含 `fighting` / `floatingFollow` / `stickTravel` / `buttonHaptics`），无损保留所有老字段并正确补齐 `schemaVersion: 2`。
- [ ] **越界钳制与白名单**：构造 `x: 999`、`scale: 0.1`、非法 `ButtonMaskKey`、超长 `label`、5 键超限 `combo`，经 `sanitizeMobileProfile` 后全部安全收敛且不抛错。
- [ ] **脏 JSON 降级**：`{corrupt json` 或错误版本号时安全回退默认配置。
- [ ] **导入导出往返一致性**：任意自定义方案经 `exportProfileToJson` → `encodeSharePayload` → `decodeSharePayload` → `importProfileFromJson` 后核心几何、绑定与开关字段完全相等。

### 8.2 真机实测验收项（iOS Safari + Android Chrome 横屏）

- [ ] **安全区适配**：在刘海屏 / 灵动岛机型横屏下，左上 `LT/LB` 与右侧边缘 `RT/Y/D-Pad` 不被圆角或摄像头裁切，隐形热区完整可点。
- [ ] **系统返回手势防误触**：Android 全面屏侧滑返回与 iOS 底部 Home 条区域不轻易干扰 `x=93` 的边缘键及划屏转向（`touch-action: none` 与 `overscroll-behavior: none` 生效）。
- [ ] **多人同 Wi-Fi 实测**：
  - 《双人成行》：1P/2P 使用 `builtin:mobile_coop3d`，单手按住 `RT` 技能同时拖动微调镜头流畅，无卡死。
  - 《人类一败涂地》：使用 `builtin:mobile_physics` 并开启 `LT/RT` Toggle 锁定，爬墙/拖拽稳定，切回微信再重连后保号正常且锁存态安全释放（不会连上就自动乱抓）。
  - 《猛兽派对》 / 《胡闹厨房》：未摸过手柄的朋友 30 秒内能盲按大号 `A` 跳跃与周边 3~4 键。
- [ ] **震动互不打断**：Android 端游玩时，游戏碰撞震动触发期间按按键不会截断游戏马达震动；iOS 端边缘视觉脉冲正常。
- [ ] **PC 透视一致性**：桌面端 1P~4P 卡片手柄预览实时准确反映手游布局发出的按键、组合键、扳机力度与右摇杆划屏轨迹，RTT 稳定保持低延迟。

---

## 9. 风险点与待实机微调参数备忘录

### 9.1 主要风险点

1. **PC 游戏死区差异过大**：不同游戏的右摇杆死区从 `0.05`（部分 Steam 独立游戏）到 `0.25`（某些主机移植大作）不等，单一默认补偿值可能偏猛或偏肉。*对策：已在 `SettingsDrawer` 暴露 `gameDeadzoneComp` 滑块，允许按游戏随方案保存。*
2. **边缘持续转向误触发**：右撇子大拇指划动收尾时若停在最右侧 `22px` 内，可能发生意外微转。*对策：仅在单手势累计移动 `>= 8px` 后才激活边缘区判定，且提供一键关闭开关。*
3. **Toggle 锁存忘记解除**：新手误触开启了 `toggle` 后以为软件出故障。*对策：默认 4 套模板均将 `toggle` 设为 `false`，锁定态配高辨识度脉冲呼吸环 + 锁标圆点，并在 `visibilitychange` / `blur` / 重连时强制全清。*
4. **小屏手机（如 667×375）扇区拥挤**：`primary 82px` + 卫星键 `58px` 在极小屏上间距可能缩紧。*对策：CSS 可配合 `@media (max-height: 360px)` 自动乘以约 `0.86` 的紧凑视口系数，防止热区大面积重叠。*

### 9.2 关键魔法参数标定表

开发完成后，建议在电脑端实机连接 Android / iOS 按下表方向微调默认值：

| 参数名 | 默认值 | 建议区间 | 调大后的体感变化 | 调小后的体感变化 |
| :--- | :---: | :---: | :--- | :--- |
| `tauSmooth` | `12ms` | `6 ~ 24ms` | 镜头更顺滑防抖，但跟手性略微变滞后 | 更跟手脆爽，但易放大手指像素阶梯抖动 |
| `refSpeed`（÷ `sensitivity`） | `1.35 px/ms` | `0.8 ~ 2.2` | 需要划得更快才能转到最大速度（更稳） | 轻轻划一点就接近满速转动（更灵） |
| `gameDeadzoneComp` | `0.14` | `0 ~ 0.30` | 轻划起步更直接，但过高会让微调变跳跃 | 微调更细腻，但易被高死区游戏吞掉输入 |
| `accelerationGamma` | `0.82` | `0.60 ~ 1.30` | 低速更温和细腻，快速甩动才加速 | 轻划响应更积极，但易显得太冲 |
| `stopGraceMs` | `22ms` | `16 ~ 40ms` | 慢划时不容易断触顿挫，但停手刹停慢半拍 | 停手刹停极干脆，但 60Hz 掉帧时可能微卡 |
| `stopDecayMs` | `22ms` | `10 ~ 60ms` | 松缓收尾带一点“阻尼惯性” | 停手瞬间骤停，适合高精度瞄准 |
| `dragCameraThresholdPx` | `10px` | `6 ~ 18px` | 更不容易在普通点击时误转镜头 | 按下立刻小幅挪动就能接管视角 |
| `edgeZonePx` | `22px` | `14 ~ 36px` | 更容易触发边缘持续转身 | 更不容易在正常划动时误触持续转身 |
| `jitterThresholdPx` | `0.6px` | `0.3 ~ 1.5px` | 彻底过滤静止手汗抖动 | 极慢微调更灵敏，但可能引入轻微抖动 |

---

> **后续行动**：将本文档放入 `D:\GAME\SnapBox\docs\MOBILE_PARTY_LAYOUT_DESIGN.md` 后，即可按 **第 7.4 节 Milestone 1 → 3** 在电脑端推进开发与实测调优。
