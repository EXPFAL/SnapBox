export type SlotIndex = 0 | 1 | 2 | 3;

export type ClientType = 'web-ios' | 'web-android' | 'web-other' | 'native';

export type PlayerSlotState = 'empty' | 'connected' | 'reconnecting';

export type ErrorCode =
  | 'ROOM_FULL'
  | 'ROOM_LOCKED'
  | 'VERSION_MISMATCH'
  | 'INVALID_MESSAGE'
  | 'DUPLICATE_SESSION'
  | 'KICKED';

export interface PlayerSlotSummary {
  slot: SlotIndex;
  state: PlayerSlotState;
  nickname: string | null;
  clientType: ClientType | null;
  rttMs: number | null;
}

export interface InputState {
  seq: number;
  buttons: number;
  lt: number;
  rt: number;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  flags: number;
}

export interface RumbleFeedback {
  largeMotor: number;
  smallMotor: number;
  led: number;
}

export interface HelloMessage {
  type: 'hello';
  protocolVersion: number;
  deviceId: string;
  nickname: string;
  clientType: ClientType;
  userAgent?: string;
}

export interface WelcomeMessage {
  type: 'welcome';
  protocolVersion: number;
  slot: SlotIndex;
  roomLocked: boolean;
  players: PlayerSlotSummary[];
  serverVersion: string;
  previewMode: boolean;
  gracePeriodMs: number;
}

export interface SlotUpdateMessage {
  type: 'slot_update';
  slot: SlotIndex;
  players: PlayerSlotSummary[];
}

export interface PingMessage {
  type: 'ping';
  ts: number;
}

export interface PongMessage {
  type: 'pong';
  ts: number;
}

export interface KickMessage {
  type: 'kick';
  reason: string;
}

export interface RoomLockMessage {
  type: 'room_lock';
  locked: boolean;
}

export interface ErrorMessage {
  type: 'error';
  code: ErrorCode;
  message: string;
}

export type ClientControlMessage = HelloMessage | PingMessage | PongMessage;

export type ServerControlMessage =
  | WelcomeMessage
  | SlotUpdateMessage
  | PingMessage
  | PongMessage
  | KickMessage
  | RoomLockMessage
  | ErrorMessage;

export type ControlMessage = ClientControlMessage | ServerControlMessage;

export class ProtocolError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'ProtocolError';
    this.code = code;
  }
}

export function createNeutralInputState(seq = 0, flags = 0): InputState {
  return {
    seq: seq & 0xffff,
    buttons: 0,
    lt: 0,
    rt: 0,
    lx: 0,
    ly: 0,
    rx: 0,
    ry: 0,
    flags: flags & 0xff,
  };
}
