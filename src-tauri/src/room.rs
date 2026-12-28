use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use tokio::sync::mpsc::UnboundedSender;
use tokio::sync::Notify;

use crate::protocol::{
    is_newer_seq, ClientType, ErrorCode, InputFrame, PlayerSlotState, PlayerSlotSummary,
    RumbleFrame, ServerControlMessage, DEFAULT_GRACE_PERIOD_MS, MAX_SLOTS, PROTOCOL_VERSION,
};
use crate::vigem::{DriverStatus, GamepadDriver};

const MAX_NICKNAME_CHARS: usize = 24;

#[derive(Debug, Clone)]
pub enum OutboundWsMessage {
    Text(String),
    Binary(Vec<u8>),
    Close,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InputTelemetry {
    pub seq: u16,
    pub buttons: u16,
    pub lt: u8,
    pub rt: u8,
    pub lx: i16,
    pub ly: i16,
    pub rx: i16,
    pub ry: i16,
    pub flags: u8,
}

impl From<&InputFrame> for InputTelemetry {
    fn from(f: &InputFrame) -> Self {
        Self {
            seq: f.seq,
            buttons: f.buttons,
            lt: f.lt,
            rt: f.rt,
            lx: f.lx,
            ly: f.ly,
            rx: f.rx,
            ry: f.ry,
            flags: f.flags,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RumbleTelemetry {
    pub large_motor: u8,
    pub small_motor: u8,
    pub led: u8,
}

impl From<&RumbleFrame> for RumbleTelemetry {
    fn from(f: &RumbleFrame) -> Self {
        Self {
            large_motor: f.large_motor,
            small_motor: f.small_motor,
            led: f.led,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotTelemetry {
    pub slot: u8,
    pub state: PlayerSlotState,
    pub nickname: Option<String>,
    pub client_type: Option<ClientType>,
    pub rtt_ms: Option<f64>,
    pub grace_remaining_sec: Option<u64>,
    pub input: InputTelemetry,
    pub rumble: RumbleTelemetry,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoomSnapshot {
    pub protocol_version: u32,
    pub server_version: String,
    pub server_port: u16,
    pub selected_ip: String,
    pub bind_error: Option<String>,
    pub room_locked: bool,
    pub driver_status: DriverStatus,
    pub grace_period_ms: u64,
    pub slots: Vec<SlotTelemetry>,
}

struct SlotEntry {
    slot: u8,
    state: PlayerSlotState,
    device_id: Option<String>,
    nickname: Option<String>,
    client_type: Option<ClientType>,
    session_id: Option<u64>,
    outbound_tx: Option<UnboundedSender<OutboundWsMessage>>,
    rtt_ms: Option<f64>,
    last_seq: Option<u16>,
    input: InputFrame,
    rumble: RumbleFrame,
    disconnected_at: Option<Instant>,
}

impl SlotEntry {
    fn empty(slot: u8) -> Self {
        Self {
            slot,
            state: PlayerSlotState::Empty,
            device_id: None,
            nickname: None,
            client_type: None,
            session_id: None,
            outbound_tx: None,
            rtt_ms: None,
            last_seq: None,
            input: InputFrame::default(),
            rumble: RumbleFrame {
                large_motor: 0,
                small_motor: 0,
                led: slot,
            },
            disconnected_at: None,
        }
    }

    fn reset_to_empty(&mut self) {
        *self = Self::empty(self.slot);
    }

    fn summary(&self) -> PlayerSlotSummary {
        PlayerSlotSummary {
            slot: self.slot,
            state: self.state,
            nickname: self.nickname.clone(),
            client_type: self.client_type,
            rtt_ms: self.rtt_ms,
        }
    }

    fn telemetry(&self, grace_period: Duration) -> SlotTelemetry {
        let grace_remaining_sec = match (self.state, self.disconnected_at) {
            (PlayerSlotState::Reconnecting, Some(at)) => {
                let elapsed = at.elapsed();
                Some(grace_period.saturating_sub(elapsed).as_secs())
            }
            _ => None,
        };
        SlotTelemetry {
            slot: self.slot,
            state: self.state,
            nickname: self.nickname.clone(),
            client_type: self.client_type,
            rtt_ms: self.rtt_ms,
            grace_remaining_sec,
            input: InputTelemetry::from(&self.input),
            rumble: RumbleTelemetry::from(&self.rumble),
        }
    }
}

struct RoomInner {
    room_locked: bool,
    grace_period: Duration,
    slots: [SlotEntry; MAX_SLOTS],
}

impl RoomInner {
    fn new(grace_period: Duration) -> Self {
        Self {
            room_locked: false,
            grace_period,
            slots: [
                SlotEntry::empty(0),
                SlotEntry::empty(1),
                SlotEntry::empty(2),
                SlotEntry::empty(3),
            ],
        }
    }

    fn players_summary(&self) -> Vec<PlayerSlotSummary> {
        self.slots.iter().map(SlotEntry::summary).collect()
    }

    fn broadcast_slot_updates(&self, skip_session: Option<u64>) {
        let players = self.players_summary();
        for entry in &self.slots {
            if entry.state != PlayerSlotState::Connected {
                continue;
            }
            if skip_session.is_some() && entry.session_id == skip_session {
                continue;
            }
            if let Some(ref tx) = entry.outbound_tx {
                let msg = ServerControlMessage::SlotUpdate {
                    slot: entry.slot,
                    players: players.clone(),
                };
                if let Ok(json) = serde_json::to_string(&msg) {
                    let _ = tx.send(OutboundWsMessage::Text(json));
                }
            }
        }
    }
}

fn sanitize_nickname(raw: &str, slot: u8) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return format!("Player {}", slot + 1);
    }
    trimmed.chars().take(MAX_NICKNAME_CHARS).collect()
}

pub struct RoomManager {
    driver: Arc<dyn GamepadDriver>,
    inner: Mutex<RoomInner>,
    next_session_id: AtomicU64,
    dirty: AtomicBool,
    pub state_notify: Notify,
}

impl RoomManager {
    pub fn new(driver: Arc<dyn GamepadDriver>) -> Self {
        Self::with_grace_period(driver, Duration::from_millis(DEFAULT_GRACE_PERIOD_MS))
    }

    pub fn with_grace_period(driver: Arc<dyn GamepadDriver>, grace_period: Duration) -> Self {
        Self {
            driver,
            inner: Mutex::new(RoomInner::new(grace_period)),
            next_session_id: AtomicU64::new(1),
            dirty: AtomicBool::new(false),
            state_notify: Notify::new(),
        }
    }

    pub fn allocate_session_id(&self) -> u64 {
        self.next_session_id.fetch_add(1, Ordering::Relaxed)
    }

    pub fn take_dirty(&self) -> bool {
        self.dirty.swap(false, Ordering::AcqRel)
    }

    fn mark_dirty(&self) {
        self.dirty.store(true, Ordering::Release);
    }

    fn notify_structural(&self) {
        self.dirty.store(true, Ordering::Release);
        self.state_notify.notify_waiters();
    }

    pub fn handle_hello(
        &self,
        session_id: u64,
        protocol_version: u32,
        device_id: String,
        nickname: String,
        client_type: ClientType,
        tx: UnboundedSender<OutboundWsMessage>,
    ) -> Result<u8, (ErrorCode, String)> {
        if protocol_version != PROTOCOL_VERSION {
            return Err((
                ErrorCode::VersionMismatch,
                format!(
                    "协议版本不匹配：服务端 v{PROTOCOL_VERSION}，客户端 v{protocol_version}"
                ),
            ));
        }
        let device_id = device_id.trim().to_string();
        if device_id.is_empty() {
            return Err((
                ErrorCode::InvalidMessage,
                "deviceId 不能为空".to_string(),
            ));
        }

        let mut plug_slot_idx: Option<u8> = None;
        let assigned_slot: u8;

        {
            let mut inner = self.inner.lock().unwrap();

            // Check if device already owns a slot (connected or reconnecting).
            let existing_idx = inner
                .slots
                .iter()
                .position(|s| s.device_id.as_deref() == Some(device_id.as_str()));

            if let Some(idx) = existing_idx {
                let entry = &mut inner.slots[idx];
                assigned_slot = entry.slot;

                if entry.state == PlayerSlotState::Connected {
                    if let Some(old_tx) = entry.outbound_tx.take() {
                        let dup = ServerControlMessage::Error {
                            code: ErrorCode::DuplicateSession,
                            message: "该设备已在其他标签页重新连接".to_string(),
                        };
                        if let Ok(json) = serde_json::to_string(&dup) {
                            let _ = old_tx.send(OutboundWsMessage::Text(json));
                        }
                        let _ = old_tx.send(OutboundWsMessage::Close);
                    }
                }

                entry.state = PlayerSlotState::Connected;
                entry.session_id = Some(session_id);
                entry.outbound_tx = Some(tx.clone());
                entry.nickname = Some(sanitize_nickname(&nickname, assigned_slot));
                entry.client_type = Some(client_type);
                entry.last_seq = None;
                entry.disconnected_at = None;
                entry.input = InputFrame::default();
            } else {
                if inner.room_locked {
                    return Err((
                        ErrorCode::RoomLocked,
                        "房间已锁定，暂不接受新设备加入".to_string(),
                    ));
                }
                let Some(empty_idx) = inner
                    .slots
                    .iter()
                    .position(|s| s.state == PlayerSlotState::Empty)
                else {
                    return Err((
                        ErrorCode::RoomFull,
                        "房间已满（最多支持 4 位玩家）".to_string(),
                    ));
                };

                let entry = &mut inner.slots[empty_idx];
                assigned_slot = entry.slot;
                entry.state = PlayerSlotState::Connected;
                entry.device_id = Some(device_id);
                entry.nickname = Some(sanitize_nickname(&nickname, assigned_slot));
                entry.client_type = Some(client_type);
                entry.session_id = Some(session_id);
                entry.outbound_tx = Some(tx.clone());
                entry.rtt_ms = None;
                entry.last_seq = None;
                entry.input = InputFrame::default();
                entry.rumble = RumbleFrame {
                    large_motor: 0,
                    small_motor: 0,
                    led: assigned_slot,
                };
                entry.disconnected_at = None;
                plug_slot_idx = Some(assigned_slot);
            }

            let welcome = ServerControlMessage::Welcome {
                protocol_version: PROTOCOL_VERSION,
                slot: assigned_slot,
                room_locked: inner.room_locked,
                players: inner.players_summary(),
                server_version: env!("CARGO_PKG_VERSION").to_string(),
                preview_mode: self.driver.is_preview_mode(),
                grace_period_ms: inner.grace_period.as_millis() as u64,
            };
            if let Ok(json) = serde_json::to_string(&welcome) {
                let _ = tx.send(OutboundWsMessage::Text(json));
            }
            inner.broadcast_slot_updates(Some(session_id));
        }

        if let Some(slot) = plug_slot_idx {
            self.driver.ensure_plugged(slot);
        } else {
            self.driver.reset_neutral(assigned_slot);
        }

        self.notify_structural();
        Ok(assigned_slot)
    }

    pub fn handle_input(&self, session_id: u64, frame: InputFrame) {
        let mut action: Option<(u8, bool)> = None;
        {
            let mut inner = self.inner.lock().unwrap();
            if let Some(entry) = inner
                .slots
                .iter_mut()
                .find(|s| s.session_id == Some(session_id) && s.state == PlayerSlotState::Connected)
            {
                if frame.is_force_neutral() {
                    let neutral = InputFrame::neutral(frame.seq, frame.flags);
                    entry.input = neutral;
                    entry.last_seq = Some(frame.seq);
                    action = Some((entry.slot, true));
                } else {
                    let accept = match entry.last_seq {
                        Some(prev) => is_newer_seq(frame.seq, prev),
                        None => true,
                    };
                    if accept {
                        entry.input = frame;
                        entry.last_seq = Some(frame.seq);
                        action = Some((entry.slot, false));
                    }
                }
            }
        }

        if let Some((slot, force_neutral)) = action {
            if force_neutral {
                self.driver.reset_neutral(slot);
            } else {
                self.driver.update_input(slot, &frame);
            }
            self.mark_dirty();
        }
    }

    pub fn handle_disconnect(&self, session_id: u64) {
        let mut neutralized_slot = None;
        {
            let mut inner = self.inner.lock().unwrap();
            if let Some(entry) = inner
                .slots
                .iter_mut()
                .find(|s| s.session_id == Some(session_id))
            {
                entry.session_id = None;
                entry.outbound_tx = None;
                entry.rtt_ms = None;
                entry.input = InputFrame::default();
                entry.state = PlayerSlotState::Reconnecting;
                entry.disconnected_at = Some(Instant::now());
                neutralized_slot = Some(entry.slot);
                inner.broadcast_slot_updates(None);
            }
        }

        if let Some(slot) = neutralized_slot {
            self.driver.reset_neutral(slot);
            self.notify_structural();
        }
    }

    pub fn expire_reconnecting_slots(&self) {
        let mut expired = Vec::new();
        {
            let mut inner = self.inner.lock().unwrap();
            let grace = inner.grace_period;
            for entry in &mut inner.slots {
                if entry.state == PlayerSlotState::Reconnecting {
                    if let Some(at) = entry.disconnected_at {
                        if at.elapsed() >= grace {
                            expired.push(entry.slot);
                            entry.reset_to_empty();
                        }
                    }
                }
            }
            if !expired.is_empty() {
                inner.broadcast_slot_updates(None);
            }
        }

        if !expired.is_empty() {
            for slot in expired {
                self.driver.unplug(slot);
            }
            self.notify_structural();
        }
    }

    pub fn swap_slots(&self, slot_a: u8, slot_b: u8) -> Result<(), String> {
        if slot_a as usize >= MAX_SLOTS || slot_b as usize >= MAX_SLOTS {
            return Err("无效的槽位编号".to_string());
        }
        if slot_a == slot_b {
            return Ok(());
        }

        let (a_occupied, b_occupied);
        {
            let mut inner = self.inner.lock().unwrap();
            let a = slot_a as usize;
            let b = slot_b as usize;
            inner.slots.swap(a, b);
            inner.slots[a].slot = slot_a;
            inner.slots[b].slot = slot_b;
            inner.slots[a].input = InputFrame::default();
            inner.slots[b].input = InputFrame::default();
            inner.slots[a].rumble.led = slot_a;
            inner.slots[b].rumble.led = slot_b;
            a_occupied = inner.slots[a].state != PlayerSlotState::Empty;
            b_occupied = inner.slots[b].state != PlayerSlotState::Empty;
            inner.broadcast_slot_updates(None);
        }

        self.driver.reset_neutral(slot_a);
        self.driver.reset_neutral(slot_b);
        if a_occupied {
            self.driver.ensure_plugged(slot_a);
        } else {
            self.driver.unplug(slot_a);
        }
        if b_occupied {
            self.driver.ensure_plugged(slot_b);
        } else {
            self.driver.unplug(slot_b);
        }

        self.notify_structural();
        Ok(())
    }

    pub fn kick_slot(&self, slot: u8, reason: String) -> Result<(), String> {
        if slot as usize >= MAX_SLOTS {
            return Err("无效的槽位编号".to_string());
        }

        let old_tx: Option<UnboundedSender<OutboundWsMessage>>;
        {
            let mut inner = self.inner.lock().unwrap();
            let entry = &mut inner.slots[slot as usize];
            old_tx = entry.outbound_tx.take();
            entry.reset_to_empty();
            inner.broadcast_slot_updates(None);
        }

        if let Some(tx) = old_tx {
            let msg = ServerControlMessage::Kick { reason };
            if let Ok(json) = serde_json::to_string(&msg) {
                let _ = tx.send(OutboundWsMessage::Text(json));
            }
            let _ = tx.send(OutboundWsMessage::Close);
        }

        self.driver.reset_neutral(slot);
        self.driver.unplug(slot);
        self.notify_structural();
        Ok(())
    }

    pub fn shutdown_all(&self) {
        let mut outbound_list = Vec::new();
        {
            let mut inner = self.inner.lock().unwrap();
            for entry in &mut inner.slots {
                if let Some(tx) = entry.outbound_tx.take() {
                    outbound_list.push(tx);
                }
                entry.reset_to_empty();
            }
        }

        let msg = ServerControlMessage::Kick {
            reason: "主机已退出 SnapBox".to_string(),
        };
        let json = serde_json::to_string(&msg).ok();
        for tx in outbound_list {
            if let Some(ref text) = json {
                let _ = tx.send(OutboundWsMessage::Text(text.clone()));
            }
            let _ = tx.send(OutboundWsMessage::Close);
        }

        for slot in 0..MAX_SLOTS as u8 {
            self.driver.reset_neutral(slot);
            self.driver.unplug(slot);
        }
    }

    pub fn set_room_locked(&self, locked: bool) {
        let mut inner = self.inner.lock().unwrap();
        inner.room_locked = locked;
        let msg = ServerControlMessage::RoomLock { locked };
        if let Ok(json) = serde_json::to_string(&msg) {
            for entry in &inner.slots {
                if entry.state == PlayerSlotState::Connected {
                    if let Some(ref tx) = entry.outbound_tx {
                        let _ = tx.send(OutboundWsMessage::Text(json.clone()));
                    }
                }
            }
        }
        drop(inner);
        self.notify_structural();
    }

    pub fn update_rtt(&self, session_id: u64, rtt_ms: f64) {
        let rounded = (rtt_ms.max(0.0) * 10.0).round() / 10.0;
        let mut inner = self.inner.lock().unwrap();
        if let Some(entry) = inner
            .slots
            .iter_mut()
            .find(|s| s.session_id == Some(session_id))
        {
            entry.rtt_ms = Some(rounded);
            drop(inner);
            self.mark_dirty();
        }
    }

    pub fn handle_rumble(&self, slot: u8, frame: RumbleFrame) {
        if slot as usize >= MAX_SLOTS {
            return;
        }
        let tx = {
            let mut inner = self.inner.lock().unwrap();
            let entry = &mut inner.slots[slot as usize];
            entry.rumble = frame;
            entry.outbound_tx.clone()
        };
        if let Some(tx) = tx {
            let _ = tx.send(OutboundWsMessage::Binary(frame.encode().to_vec()));
        }
        self.mark_dirty();
    }

    pub fn reconnect_driver(&self) -> DriverStatus {
        let occupied: Vec<u8> = {
            let inner = self.inner.lock().unwrap();
            inner
                .slots
                .iter()
                .filter(|s| s.state != PlayerSlotState::Empty)
                .map(|s| s.slot)
                .collect()
        };
        let status = self.driver.reconnect(&occupied);
        self.notify_structural();
        status
    }

    pub fn snapshot(
        &self,
        server_port: u16,
        selected_ip: &str,
        bind_error: Option<String>,
    ) -> RoomSnapshot {
        let inner = self.inner.lock().unwrap();
        let grace = inner.grace_period;
        RoomSnapshot {
            protocol_version: PROTOCOL_VERSION,
            server_version: env!("CARGO_PKG_VERSION").to_string(),
            server_port,
            selected_ip: selected_ip.to_string(),
            bind_error,
            room_locked: inner.room_locked,
            driver_status: self.driver.status(),
            grace_period_ms: grace.as_millis() as u64,
            slots: inner.slots.iter().map(|s| s.telemetry(grace)).collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use tokio::sync::mpsc::unbounded_channel;

    use super::*;
    use crate::protocol::{button_mask, INPUT_FLAG_FORCE_NEUTRAL};

    #[derive(Debug, Default)]
    struct MockDriverState {
        plugged: Vec<u8>,
        unplugged: Vec<u8>,
        neutralized: Vec<u8>,
        updates: Vec<(u8, InputFrame)>,
    }

    struct MockDriver {
        state: Mutex<MockDriverState>,
    }

    impl MockDriver {
        fn new() -> Self {
            Self {
                state: Mutex::new(MockDriverState::default()),
            }
        }
    }

    impl GamepadDriver for MockDriver {
        fn status(&self) -> DriverStatus {
            DriverStatus::PreviewMode {
                reason: "mock".to_string(),
            }
        }
        fn ensure_plugged(&self, slot: u8) {
            self.state.lock().unwrap().plugged.push(slot);
        }
        fn unplug(&self, slot: u8) {
            self.state.lock().unwrap().unplugged.push(slot);
        }
        fn update_input(&self, slot: u8, frame: &InputFrame) {
            self.state.lock().unwrap().updates.push((slot, *frame));
        }
        fn reset_neutral(&self, slot: u8) {
            self.state.lock().unwrap().neutralized.push(slot);
        }
        fn reconnect(&self, _occupied_slots: &[u8]) -> DriverStatus {
            self.status()
        }
    }

    fn make_room(grace_ms: u64) -> (RoomManager, Arc<MockDriver>) {
        let driver = Arc::new(MockDriver::new());
        let room = RoomManager::with_grace_period(driver.clone(), Duration::from_millis(grace_ms));
        (room, driver)
    }

    #[test]
    fn fills_four_slots_and_rejects_fifth() {
        let (room, driver) = make_room(60_000);
        for i in 0..4 {
            let sid = room.allocate_session_id();
            let (tx, _rx) = unbounded_channel();
            let slot = room
                .handle_hello(
                    sid,
                    PROTOCOL_VERSION,
                    format!("dev-{i}"),
                    format!("P{}", i + 1),
                    ClientType::WebIos,
                    tx,
                )
                .unwrap();
            assert_eq!(slot, i);
        }
        assert_eq!(driver.state.lock().unwrap().plugged, vec![0, 1, 2, 3]);

        let sid = room.allocate_session_id();
        let (tx, _rx) = unbounded_channel();
        let err = room
            .handle_hello(
                sid,
                PROTOCOL_VERSION,
                "dev-4".to_string(),
                "P5".to_string(),
                ClientType::WebAndroid,
                tx,
            )
            .unwrap_err();
        assert_eq!(err.0, ErrorCode::RoomFull);
    }

    #[test]
    fn reconnect_preserves_slot_even_when_locked() {
        let (room, driver) = make_room(60_000);
        let sid1 = room.allocate_session_id();
        let (tx1, _rx1) = unbounded_channel();
        assert_eq!(
            room.handle_hello(
                sid1,
                PROTOCOL_VERSION,
                "dev-a".to_string(),
                "Alice".to_string(),
                ClientType::WebIos,
                tx1,
            )
            .unwrap(),
            0
        );

        let pressed = InputFrame {
            seq: 1,
            buttons: button_mask::A,
            ..InputFrame::default()
        };
        room.handle_input(sid1, pressed);
        room.set_room_locked(true);
        room.handle_disconnect(sid1);

        assert!(driver.state.lock().unwrap().neutralized.contains(&0));
        let snap = room.snapshot(9380, "127.0.0.1", None);
        assert_eq!(snap.slots[0].state, PlayerSlotState::Reconnecting);
        assert_eq!(snap.slots[0].input.buttons, 0);

        // New device rejected while locked
        let sid_new = room.allocate_session_id();
        let (tx_new, _rx_new) = unbounded_channel();
        assert_eq!(
            room.handle_hello(
                sid_new,
                PROTOCOL_VERSION,
                "dev-b".to_string(),
                "Bob".to_string(),
                ClientType::WebAndroid,
                tx_new,
            )
            .unwrap_err()
            .0,
            ErrorCode::RoomLocked
        );

        // Returning device reclaims slot 0
        let sid2 = room.allocate_session_id();
        let (tx2, _rx2) = unbounded_channel();
        assert_eq!(
            room.handle_hello(
                sid2,
                PROTOCOL_VERSION,
                "dev-a".to_string(),
                "Alice".to_string(),
                ClientType::WebIos,
                tx2,
            )
            .unwrap(),
            0
        );
    }

    #[test]
    fn grace_period_expiry_clears_and_unplugs_slot() {
        let (room, driver) = make_room(15);
        let sid = room.allocate_session_id();
        let (tx, _rx) = unbounded_channel();
        room.handle_hello(
            sid,
            PROTOCOL_VERSION,
            "dev-exp".to_string(),
            "Temp".to_string(),
            ClientType::Native,
            tx,
        )
        .unwrap();
        room.handle_disconnect(sid);
        std::thread::sleep(Duration::from_millis(30));
        room.expire_reconnecting_slots();

        let snap = room.snapshot(9380, "127.0.0.1", None);
        assert_eq!(snap.slots[0].state, PlayerSlotState::Empty);
        assert_eq!(driver.state.lock().unwrap().unplugged, vec![0]);
    }

    #[test]
    fn duplicate_session_closes_previous_connection() {
        let (room, _driver) = make_room(60_000);
        let sid1 = room.allocate_session_id();
        let (tx1, mut rx1) = unbounded_channel();
        room.handle_hello(
            sid1,
            PROTOCOL_VERSION,
            "dev-dup".to_string(),
            "Alice".to_string(),
            ClientType::WebIos,
            tx1,
        )
        .unwrap();
        let _ = rx1.try_recv(); // welcome

        let sid2 = room.allocate_session_id();
        let (tx2, _rx2) = unbounded_channel();
        let slot = room
            .handle_hello(
                sid2,
                PROTOCOL_VERSION,
                "dev-dup".to_string(),
                "Alice2".to_string(),
                ClientType::WebIos,
                tx2,
            )
            .unwrap();
        assert_eq!(slot, 0);

        match rx1.try_recv().unwrap() {
            OutboundWsMessage::Text(s) => assert!(s.contains("DUPLICATE_SESSION")),
            _ => panic!("expected duplicate session error"),
        }
        assert!(matches!(rx1.try_recv().unwrap(), OutboundWsMessage::Close));
    }

    #[test]
    fn swap_slots_updates_client_slot_assignments() {
        let (room, driver) = make_room(60_000);
        let sid1 = room.allocate_session_id();
        let (tx1, mut rx1) = unbounded_channel();
        room.handle_hello(
            sid1,
            PROTOCOL_VERSION,
            "dev-1".to_string(),
            "Alice".to_string(),
            ClientType::WebIos,
            tx1,
        )
        .unwrap();
        let _ = rx1.try_recv(); // welcome

        room.handle_input(
            sid1,
            InputFrame {
                seq: 1,
                buttons: button_mask::X,
                ..InputFrame::default()
            },
        );

        room.swap_slots(0, 2).unwrap();
        let snap = room.snapshot(9380, "127.0.0.1", None);
        assert_eq!(snap.slots[0].state, PlayerSlotState::Empty);
        assert_eq!(snap.slots[2].state, PlayerSlotState::Connected);
        assert_eq!(snap.slots[2].input.buttons, 0);

        let ds = driver.state.lock().unwrap();
        assert!(ds.unplugged.contains(&0));
        assert!(ds.plugged.contains(&2));
        drop(ds);

        match rx1.try_recv().unwrap() {
            OutboundWsMessage::Text(s) => {
                let parsed: ServerControlMessage = serde_json::from_str(&s).unwrap();
                match parsed {
                    ServerControlMessage::SlotUpdate { slot, .. } => assert_eq!(slot, 2),
                    _ => panic!("expected SlotUpdate"),
                }
            }
            _ => panic!("expected text message"),
        }
    }

    #[test]
    fn kick_slot_clears_slot_and_sends_kick() {
        let (room, driver) = make_room(60_000);
        let sid = room.allocate_session_id();
        let (tx, mut rx) = unbounded_channel();
        room.handle_hello(
            sid,
            PROTOCOL_VERSION,
            "dev-k".to_string(),
            "Bob".to_string(),
            ClientType::WebAndroid,
            tx,
        )
        .unwrap();
        let _ = rx.try_recv(); // welcome

        room.kick_slot(0, "Removed".to_string()).unwrap();
        let snap = room.snapshot(9380, "127.0.0.1", None);
        assert_eq!(snap.slots[0].state, PlayerSlotState::Empty);
        assert!(driver.state.lock().unwrap().unplugged.contains(&0));

        match rx.try_recv().unwrap() {
            OutboundWsMessage::Text(s) => assert!(s.contains("\"type\":\"kick\"")),
            _ => panic!("expected kick message"),
        }
        assert!(matches!(rx.try_recv().unwrap(), OutboundWsMessage::Close));
    }

    #[test]
    fn sequence_ordering_and_force_neutral_rules() {
        let (room, driver) = make_room(60_000);
        let sid = room.allocate_session_id();
        let (tx, _rx) = unbounded_channel();
        room.handle_hello(
            sid,
            PROTOCOL_VERSION,
            "dev-s".to_string(),
            "Seq".to_string(),
            ClientType::WebIos,
            tx,
        )
        .unwrap();

        room.handle_input(
            sid,
            InputFrame {
                seq: 65535,
                buttons: button_mask::A,
                ..InputFrame::default()
            },
        );
        // Stale frame ignored
        room.handle_input(
            sid,
            InputFrame {
                seq: 65534,
                buttons: button_mask::B,
                ..InputFrame::default()
            },
        );
        assert_eq!(
            room.snapshot(9380, "127.0.0.1", None).slots[0]
                .input
                .buttons,
            button_mask::A
        );

        // Wrapped frame accepted
        room.handle_input(
            sid,
            InputFrame {
                seq: 0,
                buttons: button_mask::Y,
                ..InputFrame::default()
            },
        );
        assert_eq!(
            room.snapshot(9380, "127.0.0.1", None).slots[0]
                .input
                .buttons,
            button_mask::Y
        );

        // Force neutral always accepted even with same/old seq
        room.handle_input(
            sid,
            InputFrame {
                seq: 0,
                buttons: button_mask::X,
                flags: INPUT_FLAG_FORCE_NEUTRAL,
                ..InputFrame::default()
            },
        );
        assert_eq!(
            room.snapshot(9380, "127.0.0.1", None).slots[0]
                .input
                .buttons,
            0
        );
        assert!(driver.state.lock().unwrap().neutralized.contains(&0));
    }
}
