use serde::{Deserialize, Serialize};

pub const PROTOCOL_VERSION: u32 = 1;

pub const MSG_TYPE_INPUT: u8 = 0x01;
pub const MSG_TYPE_RUMBLE: u8 = 0x02;

pub const INPUT_FRAME_BYTE_LENGTH: usize = 18;
pub const RUMBLE_FRAME_BYTE_LENGTH: usize = 4;

pub const INPUT_FLAG_FORCE_NEUTRAL: u8 = 0x01;
pub const LED_UNASSIGNED: u8 = 0xff;

pub const MAX_SLOTS: usize = 4;
pub const DEFAULT_GRACE_PERIOD_MS: u64 = 60_000;

pub mod button_mask {
    pub const DPAD_UP: u16 = 0x0001;
    pub const DPAD_DOWN: u16 = 0x0002;
    pub const DPAD_LEFT: u16 = 0x0004;
    pub const DPAD_RIGHT: u16 = 0x0008;
    pub const START: u16 = 0x0010;
    pub const BACK: u16 = 0x0020;
    pub const LEFT_THUMB: u16 = 0x0040;
    pub const RIGHT_THUMB: u16 = 0x0080;
    pub const LEFT_SHOULDER: u16 = 0x0100;
    pub const RIGHT_SHOULDER: u16 = 0x0200;
    pub const GUIDE: u16 = 0x0400;
    pub const A: u16 = 0x1000;
    pub const B: u16 = 0x2000;
    pub const X: u16 = 0x4000;
    pub const Y: u16 = 0x8000;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ProtocolError {
    InvalidLength { expected: usize, actual: usize },
    InvalidMsgType { expected: u8, actual: u8 },
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct InputFrame {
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

impl InputFrame {
    pub fn neutral(seq: u16, flags: u8) -> Self {
        Self {
            seq,
            buttons: 0,
            lt: 0,
            rt: 0,
            lx: 0,
            ly: 0,
            rx: 0,
            ry: 0,
            flags,
        }
    }

    pub fn is_force_neutral(&self) -> bool {
        (self.flags & INPUT_FLAG_FORCE_NEUTRAL) != 0
    }

    pub fn encode(&self) -> [u8; INPUT_FRAME_BYTE_LENGTH] {
        let mut buf = [0u8; INPUT_FRAME_BYTE_LENGTH];
        buf[0] = MSG_TYPE_INPUT;
        buf[1..3].copy_from_slice(&self.seq.to_le_bytes());
        buf[3..5].copy_from_slice(&self.buttons.to_le_bytes());
        buf[5] = self.lt;
        buf[6] = self.rt;
        buf[7..9].copy_from_slice(&self.lx.to_le_bytes());
        buf[9..11].copy_from_slice(&self.ly.to_le_bytes());
        buf[11..13].copy_from_slice(&self.rx.to_le_bytes());
        buf[13..15].copy_from_slice(&self.ry.to_le_bytes());
        buf[15] = self.flags;
        // bytes 16..18 reserved = 0
        buf
    }

    pub fn decode(data: &[u8]) -> Result<Self, ProtocolError> {
        if data.len() != INPUT_FRAME_BYTE_LENGTH {
            return Err(ProtocolError::InvalidLength {
                expected: INPUT_FRAME_BYTE_LENGTH,
                actual: data.len(),
            });
        }
        if data[0] != MSG_TYPE_INPUT {
            return Err(ProtocolError::InvalidMsgType {
                expected: MSG_TYPE_INPUT,
                actual: data[0],
            });
        }

        Ok(Self {
            seq: u16::from_le_bytes([data[1], data[2]]),
            buttons: u16::from_le_bytes([data[3], data[4]]),
            lt: data[5],
            rt: data[6],
            lx: i16::from_le_bytes([data[7], data[8]]),
            ly: i16::from_le_bytes([data[9], data[10]]),
            rx: i16::from_le_bytes([data[11], data[12]]),
            ry: i16::from_le_bytes([data[13], data[14]]),
            flags: data[15],
        })
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct RumbleFrame {
    pub large_motor: u8,
    pub small_motor: u8,
    pub led: u8,
}

impl RumbleFrame {
    pub fn encode(&self) -> [u8; RUMBLE_FRAME_BYTE_LENGTH] {
        [MSG_TYPE_RUMBLE, self.large_motor, self.small_motor, self.led]
    }

    pub fn decode(data: &[u8]) -> Result<Self, ProtocolError> {
        if data.len() != RUMBLE_FRAME_BYTE_LENGTH {
            return Err(ProtocolError::InvalidLength {
                expected: RUMBLE_FRAME_BYTE_LENGTH,
                actual: data.len(),
            });
        }
        if data[0] != MSG_TYPE_RUMBLE {
            return Err(ProtocolError::InvalidMsgType {
                expected: MSG_TYPE_RUMBLE,
                actual: data[0],
            });
        }

        Ok(Self {
            large_motor: data[1],
            small_motor: data[2],
            led: data[3],
        })
    }
}

/// Compare two wrapping u16 sequence numbers using half-range modular arithmetic.
pub fn is_newer_seq(incoming: u16, previous: u16) -> bool {
    let diff = incoming.wrapping_sub(previous);
    diff > 0 && diff < 0x8000
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ClientType {
    #[serde(rename = "web-ios")]
    WebIos,
    #[serde(rename = "web-android")]
    WebAndroid,
    #[serde(rename = "web-other")]
    WebOther,
    #[serde(rename = "native")]
    Native,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PlayerSlotState {
    Empty,
    Connected,
    Reconnecting,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    RoomFull,
    RoomLocked,
    VersionMismatch,
    InvalidMessage,
    DuplicateSession,
    Kicked,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSlotSummary {
    pub slot: u8,
    pub state: PlayerSlotState,
    pub nickname: Option<String>,
    pub client_type: Option<ClientType>,
    pub rtt_ms: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ClientControlMessage {
    #[serde(rename_all = "camelCase")]
    Hello {
        protocol_version: u32,
        device_id: String,
        nickname: String,
        client_type: ClientType,
        #[serde(skip_serializing_if = "Option::is_none")]
        user_agent: Option<String>,
    },
    Ping {
        ts: f64,
    },
    Pong {
        ts: f64,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerControlMessage {
    #[serde(rename_all = "camelCase")]
    Welcome {
        protocol_version: u32,
        slot: u8,
        room_locked: bool,
        players: Vec<PlayerSlotSummary>,
        server_version: String,
        preview_mode: bool,
        grace_period_ms: u64,
    },
    #[serde(rename_all = "camelCase")]
    SlotUpdate {
        slot: u8,
        players: Vec<PlayerSlotSummary>,
    },
    Ping {
        ts: f64,
    },
    Pong {
        ts: f64,
    },
    Kick {
        reason: String,
    },
    RoomLock {
        locked: bool,
    },
    Error {
        code: ErrorCode,
        message: String,
    },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn input_frame_matches_reference_vector() {
        let frame = InputFrame {
            seq: 0x1234,
            buttons: button_mask::A | button_mask::LEFT_SHOULDER | button_mask::DPAD_UP,
            lt: 128,
            rt: 255,
            lx: -16384,
            ly: 32767,
            rx: 0,
            ry: -32768,
            flags: INPUT_FLAG_FORCE_NEUTRAL,
        };

        let expected: [u8; 18] = [
            0x01, 0x34, 0x12, 0x01, 0x11, 0x80, 0xff, 0x00, 0xc0, 0xff, 0x7f, 0x00, 0x00, 0x00,
            0x80, 0x01, 0x00, 0x00,
        ];

        assert_eq!(frame.encode(), expected);
        assert_eq!(InputFrame::decode(&expected).unwrap(), frame);
        assert!(frame.is_force_neutral());
    }

    #[test]
    fn input_frame_round_trips_extremes_and_rejects_bad_data() {
        let extremes = InputFrame {
            seq: u16::MAX,
            buttons: u16::MAX,
            lt: 0,
            rt: 255,
            lx: i16::MIN,
            ly: i16::MAX,
            rx: i16::MAX,
            ry: i16::MIN,
            flags: 0xff,
        };
        assert_eq!(InputFrame::decode(&extremes.encode()).unwrap(), extremes);

        assert_eq!(
            InputFrame::decode(&[0u8; 17]),
            Err(ProtocolError::InvalidLength {
                expected: 18,
                actual: 17
            })
        );
        let mut wrong_type = [0u8; 18];
        wrong_type[0] = MSG_TYPE_RUMBLE;
        assert_eq!(
            InputFrame::decode(&wrong_type),
            Err(ProtocolError::InvalidMsgType {
                expected: MSG_TYPE_INPUT,
                actual: MSG_TYPE_RUMBLE
            })
        );
    }

    #[test]
    fn rumble_frame_matches_reference_vector() {
        let frame = RumbleFrame {
            large_motor: 200,
            small_motor: 64,
            led: 2,
        };
        let expected: [u8; 4] = [0x02, 0xc8, 0x40, 0x02];
        assert_eq!(frame.encode(), expected);
        assert_eq!(RumbleFrame::decode(&expected).unwrap(), frame);

        let unassigned = RumbleFrame {
            large_motor: 0,
            small_motor: 255,
            led: LED_UNASSIGNED,
        };
        assert_eq!(
            RumbleFrame::decode(&unassigned.encode()).unwrap(),
            unassigned
        );

        assert_eq!(
            RumbleFrame::decode(&[0x02, 0, 0]),
            Err(ProtocolError::InvalidLength {
                expected: 4,
                actual: 3
            })
        );
        assert_eq!(
            RumbleFrame::decode(&[0x01, 0, 0, 0]),
            Err(ProtocolError::InvalidMsgType {
                expected: MSG_TYPE_RUMBLE,
                actual: MSG_TYPE_INPUT
            })
        );
    }

    #[test]
    fn sequence_wrap_around_logic() {
        assert!(is_newer_seq(1, 0));
        assert!(is_newer_seq(0, 65535));
        assert!(is_newer_seq(5, 65535));
        assert!(!is_newer_seq(65534, 65535));
        assert!(!is_newer_seq(10, 10));
        assert!(!is_newer_seq(0, 1));
    }

    #[test]
    fn json_control_messages_round_trip() {
        let hello = ClientControlMessage::Hello {
            protocol_version: PROTOCOL_VERSION,
            device_id: "dev-123".to_string(),
            nickname: "Alice".to_string(),
            client_type: ClientType::WebIos,
            user_agent: Some("Safari".to_string()),
        };
        let hello_json = serde_json::to_string(&hello).unwrap();
        assert!(hello_json.contains("\"type\":\"hello\""));
        assert!(hello_json.contains("\"protocolVersion\":1"));
        assert!(hello_json.contains("\"clientType\":\"web-ios\""));
        assert_eq!(
            serde_json::from_str::<ClientControlMessage>(&hello_json).unwrap(),
            hello
        );

        let welcome = ServerControlMessage::Welcome {
            protocol_version: PROTOCOL_VERSION,
            slot: 0,
            room_locked: false,
            players: vec![PlayerSlotSummary {
                slot: 0,
                state: PlayerSlotState::Connected,
                nickname: Some("Alice".to_string()),
                client_type: Some(ClientType::WebIos),
                rtt_ms: Some(3.0),
            }],
            server_version: "0.1.0".to_string(),
            preview_mode: true,
            grace_period_ms: DEFAULT_GRACE_PERIOD_MS,
        };
        let welcome_json = serde_json::to_string(&welcome).unwrap();
        assert!(welcome_json.contains("\"type\":\"welcome\""));
        assert!(welcome_json.contains("\"gracePeriodMs\":60000"));
        assert_eq!(
            serde_json::from_str::<ServerControlMessage>(&welcome_json).unwrap(),
            welcome
        );

        let err = ServerControlMessage::Error {
            code: ErrorCode::RoomFull,
            message: "Room is full".to_string(),
        };
        let err_json = serde_json::to_string(&err).unwrap();
        assert!(err_json.contains("\"code\":\"ROOM_FULL\""));
        assert_eq!(
            serde_json::from_str::<ServerControlMessage>(&err_json).unwrap(),
            err
        );
    }
}
