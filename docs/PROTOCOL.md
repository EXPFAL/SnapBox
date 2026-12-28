# SnapBox Protocol v1 规范

- **协议版本**：`PROTOCOL_VERSION = 1`
- **适用范围**：SnapBox PC 桌面端（服务端）、官方手机扫码网页手柄端，以及未来原生 iOS/Android App 或第三方客户端。
- **目标延迟**：局域网端到端 RTT `< 5ms`。

---

## 1. 传输通道

- **连接地址**：`ws://<host>:<port>/ws`
- **帧类型划分**：
  - **UTF-8 文本帧**：JSON 控制信令（低频、可读、易扩展）。
  - **二进制帧**：固定长度、**小端序（Little-Endian）** 紧凑帧（高频手柄输入与震动反馈，零冗余解析开销）。

---

## 2. 公共常量与枚举

| 名称 | 值 | 说明 |
| :--- | :---: | :--- |
| `PROTOCOL_VERSION` | `1` | 协议主版本号 |
| `MSG_TYPE_INPUT` | `0x01` | 客户端 → PC 二进制手柄输入帧标识 |
| `MSG_TYPE_RUMBLE` | `0x02` | PC → 客户端 二进制震动与 LED 回传帧标识 |
| `INPUT_FRAME_BYTE_LENGTH` | `18` | 输入帧固定字节长度 |
| `RUMBLE_FRAME_BYTE_LENGTH` | `4` | 震动回传帧固定字节长度 |
| `INPUT_FLAG_FORCE_NEUTRAL` | `0x01` | 输入帧标志位 bit0：强制归零 / 失焦释放 |
| `LED_UNASSIGNED` | `0xFF` | 未分配 / 异常 XInput 玩家灯编号 |
| `MAX_SLOTS` | `4` | 最大支持槽位数（1P~4P） |
| `DEFAULT_GRACE_PERIOD_MS` | `60000` | 断线重连默认保号宽限期（60 秒） |

### 2.1 玩家槽位与色标（`SlotIndex`）

| `slot` | 显示名 | 主题色 | 色标名称 |
| :---: | :---: | :---: | :--- |
| `0` | `1P` | `#22C55E` | 活力绿（Green） |
| `1` | `2P` | `#3B82F6` | 科技蓝（Blue） |
| `2` | `3P` | `#F59E0B` | 琥珀橙（Amber） |
| `3` | `4P` | `#A855F7` | 霓虹紫（Purple） |

### 2.2 客户端类型（`ClientType`）

- `"web-ios"`：iOS Safari / 移动端浏览器网页手柄
- `"web-android"`：Android Chrome / 移动端浏览器网页手柄
- `"web-other"`：其他网页端客户端
- `"native"`：原生 iOS/Android App 或第三方自定义客户端

### 2.3 槽位状态（`PlayerSlotState`）

- `"empty"`：空槽位
- `"connected"`：已连接并处于活跃状态
- `"reconnecting"`：已断开，处于保号宽限期内

### 2.4 错误码（`ErrorCode`）

| `code` | 说明 |
| :--- | :--- |
| `ROOM_FULL` | 4 个槽位已满且无可复用保号 |
| `ROOM_LOCKED` | 房间已锁定，拒绝新设备加入（已保号设备可重连） |
| `VERSION_MISMATCH` | 客户端 `protocolVersion` 与服务端不匹配 |
| `INVALID_MESSAGE` | 信令 JSON 非法或字段缺失/类型错误 |
| `DUPLICATE_SESSION` | 同一 `deviceId` 建立新会话，旧会话被顶替 |
| `KICKED` | 被桌面端手动踢出 |

---

## 3. 二进制帧格式（Little-Endian）

### 3.1 `0x01` — 手柄输入帧（Client → PC，固定 18 字节）

| 偏移 (Byte) | 长度 | 字段名 | 类型 | 取值与说明 |
| :---: | :---: | :--- | :---: | :--- |
| `0` | 1 | `msgType` | `u8` | 固定 `0x01` |
| `1..2` | 2 | `seq` | `u16` | 递增帧序号，`0..65535` 循环回绕 |
| `3..4` | 2 | `buttons` | `u16` | Xbox 360 / XInput（`XUSB_BUTTON`）位掩码，详见下表 |
| `5` | 1 | `lt` | `u8` | 左扳机 LT，`0..255` |
| `6` | 1 | `rt` | `u8` | 右扳机 RT，`0..255` |
| `7..8` | 2 | `lx` | `i16` | 左摇杆 X 轴，`-32768..32767`，向右为正 |
| `9..10` | 2 | `ly` | `i16` | 左摇杆 Y 轴，`-32768..32767`，向上为正 |
| `11..12` | 2 | `rx` | `i16` | 右摇杆 X 轴，`-32768..32767`，向右为正 |
| `13..14` | 2 | `ry` | `i16` | 右摇杆 Y 轴，`-32768..32767`，向上为正 |
| `15` | 1 | `flags` | `u8` | bit0 (`0x01`) = `FORCE_NEUTRAL`；其余位预留置 `0` |
| `16..17` | 2 | `reserved` | `u16` | 对齐与后续扩展预留，当前固定填 `0` |

#### `buttons` 位掩码（XInput / `XUSB_BUTTON`）

| 位（hex） | 名称 | Xbox 按键 |
| :---: | :--- | :--- |
| `0x0001` | `DPAD_UP` | 十字键 上 |
| `0x0002` | `DPAD_DOWN` | 十字键 下 |
| `0x0004` | `DPAD_LEFT` | 十字键 左 |
| `0x0008` | `DPAD_RIGHT` | 十字键 右 |
| `0x0010` | `START` | Menu / Start |
| `0x0020` | `BACK` | View / Back |
| `0x0040` | `LEFT_THUMB` | 左摇杆按下（LS） |
| `0x0080` | `RIGHT_THUMB` | 右摇杆按下（RS） |
| `0x0100` | `LEFT_SHOULDER` | 左肩键（LB） |
| `0x0200` | `RIGHT_SHOULDER` | 右肩键（RB） |
| `0x0400` | `GUIDE` | Xbox / Guide 键 |
| `0x0800` | *(reserved)* | 保留位，置 `0` |
| `0x1000` | `A` | A |
| `0x2000` | `B` | B |
| `0x4000` | `X` | X |
| `0x8000` | `Y` | Y |

#### 标准参考测试向量（TS 与 Rust 共享）

- 输入状态：`seq = 0x1234`, `buttons = A | LB | DPAD_UP` (`0x1101`), `lt = 128`, `rt = 255`, `lx = -16384`, `ly = 32767`, `rx = 0`, `ry = -32768`, `flags = 0x01`
- 对应 18 字节（hex）：
  ```text
  01 34 12 01 11 80 ff 00 c0 ff 7f 00 00 00 80 01 00 00
  ```

### 3.2 `0x02` — 震动与 LED 回传帧（PC → Client，固定 4 字节）

| 偏移 (Byte) | 长度 | 字段名 | 类型 | 取值与说明 |
| :---: | :---: | :--- | :---: | :--- |
| `0` | 1 | `msgType` | `u8` | 固定 `0x02` |
| `1` | 1 | `largeMotor` | `u8` | 大马达（低频重震）强度，`0..255` |
| `2` | 1 | `smallMotor` | `u8` | 小马达（高频轻震）强度，`0..255` |
| `3` | 1 | `led` | `u8` | XInput 分配的玩家灯编号，`0..3` 对应 1P~4P，`0xFF` 表示未分配 |

#### 标准参考测试向量（TS 与 Rust 共享）

- 震动状态：`largeMotor = 200` (`0xC8`), `smallMotor = 64` (`0x40`), `led = 2` (`0x02`)
- 对应 4 字节（hex）：
  ```text
  02 c8 40 02
  ```

---

## 4. JSON 控制信令（文本帧）

所有 JSON 消息必须包含字符串字段 `type`。

### 4.1 槽位摘要结构（`PlayerSlotSummary`）

```json
{
  "slot": 0,
  "state": "connected",
  "nickname": "Player 1",
  "clientType": "web-ios",
  "rttMs": 3
}
```

> `nickname`、`clientType`、`rttMs` 在空槽位时可为 `null`。

### 4.2 客户端 → PC

#### `hello` — 入房握手

```json
{
  "type": "hello",
  "protocolVersion": 1,
  "deviceId": "550e8400-e29b-41d4-a716-446655440000",
  "nickname": "小明",
  "clientType": "web-ios",
  "userAgent": "Mozilla/5.0 ..."
}
```

- `protocolVersion`：必填，整数，必须等于 `1`。
- `deviceId`：必填，非空字符串（推荐客户端持久化 UUID，用于断线重连保号）。
- `nickname`：必填，显示名称（建议服务端限制最大长度）。
- `clientType`：必填，见 §2.2。
- `userAgent`：可选，调试与设备识别用。

#### `ping` / `pong` — 心跳与 RTT 测算

```json
{ "type": "ping", "ts": 1735365966123 }
```

```json
{ "type": "pong", "ts": 1735365966123 }
```

### 4.3 PC → 客户端

#### `welcome` — 入房确认

```json
{
  "type": "welcome",
  "protocolVersion": 1,
  "slot": 0,
  "roomLocked": false,
  "players": [
    { "slot": 0, "state": "connected", "nickname": "小明", "clientType": "web-ios", "rttMs": null }
  ],
  "serverVersion": "0.1.0",
  "previewMode": false,
  "gracePeriodMs": 60000
}
```

#### `slot_update` — 槽位变更 / 交换通知

```json
{
  "type": "slot_update",
  "slot": 1,
  "players": [
    { "slot": 0, "state": "empty", "nickname": null, "clientType": null, "rttMs": null },
    { "slot": 1, "state": "connected", "nickname": "小明", "clientType": "web-ios", "rttMs": 4 }
  ]
}
```

#### `ping` / `pong` — 双向心跳

格式与 §4.2 相同，收到 `ping` 时应立即原样回传 `ts` 作为 `pong`。

#### `kick` — 踢出通知

```json
{ "type": "kick", "reason": "Removed by host" }
```

#### `room_lock` — 房间锁定状态广播

```json
{ "type": "room_lock", "locked": true }
```

#### `error` — 错误通知

```json
{ "type": "error", "code": "ROOM_FULL", "message": "All 4 player slots are occupied." }
```

---

## 5. 会话生命周期与可靠性规则

### 5.1 握手与断线保号（60s 宽限期）

1. 客户端建立 WebSocket 连接后，必须先发送 `hello`；服务端校验 `protocolVersion` 与房间状态后返回 `welcome` 或 `error`。
2. 服务端将 `deviceId` 与分配的 `slot`（`0..3`）绑定。
3. 当连接意外断开时，槽位进入 `"reconnecting"` 状态并保留 `gracePeriodMs`（默认 `60000ms`）：
   - 宽限期内同一 `deviceId` 重连，自动恢复原槽位与顺序。
   - 即使房间已锁定，已保号的 `deviceId` 仍允许重连。
   - 超时未重连则释放槽位并置为 `"empty"`。
4. 若同一 `deviceId` 建立新连接而旧连接尚未关闭，服务端关闭旧连接（可发送 `DUPLICATE_SESSION`）并由新连接接管该槽位。

### 5.2 帧序号（`seq`）乱序与回绕判定

`seq` 为 `u16`（`0..65535`），递增并在溢出后回绕至 `0`。判断 `incoming` 是否比上一帧 `previous` 更新时，使用 16 位模差：

```text
diff = (incoming - previous) & 0xFFFF
isNewer = diff > 0 && diff < 0x8000
```

- `incoming = 0, previous = 65535` → `diff = 1` → 判定为更新帧。
- `incoming = 65534, previous = 65535` → `diff = 65535` → 判定为旧帧并丢弃。
- **例外**：当输入帧携带 `INPUT_FLAG_FORCE_NEUTRAL`（`0x01`）标志时，服务端应优先执行归零释放，确保不卡键。

### 5.3 强制归零（防卡键）

以下任意情况触发时，必须立即向对应虚拟手柄下发全零报告（`buttons = 0`, `lt = 0`, `rt = 0`, `lx = ly = rx = ry = 0`）：

- 客户端页面失焦（`visibilitychange` / `blur`）或发送含 `INPUT_FLAG_FORCE_NEUTRAL` 的帧；
- WebSocket 连接断开、心跳超时或被踢出；
- 槽位发生交换或重新分配（先对旧槽位归零）。

---

## 6. 原生 App 与第三方客户端扩展指引

任何语言实现的原生 iOS/Android App 或第三方工具均可直接接入 SnapBox：

1. 通过 `ws://<host>:<port>/ws` 建立 WebSocket 连接；
2. 发送 `hello`（将 `clientType` 设为 `"native"`，并使用设备唯一持久化的 `deviceId`）；
3. 收到 `welcome` 后，按需以 `60Hz ~ 125Hz` 发送 18 字节 `0x01` 二进制输入帧，并定期交换 `ping`/`pong` 测算 RTT；
4. 监听 4 字节 `0x02` 二进制震动回传帧，将 `largeMotor` / `smallMotor`（`0..255`）映射至原生触觉引擎（如 iOS Core Haptics、Android VibrationEffect），并将 `led`（`0..3`）同步到客户端玩家编号指示灯；
5. 应用退至后台或断开前，发送一帧携带 `INPUT_FLAG_FORCE_NEUTRAL` 的全零 `0x01` 帧。
