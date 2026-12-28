import {
  ProtocolError,
  type ClientControlMessage,
  type ClientType,
  type ControlMessage,
  type ErrorCode,
  type PlayerSlotState,
  type PlayerSlotSummary,
  type ServerControlMessage,
  type SlotIndex,
} from './types.js';

const CLIENT_TYPES = new Set<string>(['web-ios', 'web-android', 'web-other', 'native']);
const SLOT_STATES = new Set<string>(['empty', 'connected', 'reconnecting']);
const ERROR_CODES = new Set<string>([
  'ROOM_FULL',
  'ROOM_LOCKED',
  'VERSION_MISMATCH',
  'INVALID_MESSAGE',
  'DUPLICATE_SESSION',
  'KICKED',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSlotIndex(value: unknown): value is SlotIndex {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isClientType(value: unknown): value is ClientType {
  return typeof value === 'string' && CLIENT_TYPES.has(value);
}

function isSlotState(value: unknown): value is PlayerSlotState {
  return typeof value === 'string' && SLOT_STATES.has(value);
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && ERROR_CODES.has(value);
}

function parseJsonObject(raw: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ProtocolError('INVALID_MESSAGE', 'Failed to parse JSON control message');
  }
  if (!isRecord(parsed)) {
    throw new ProtocolError('INVALID_MESSAGE', 'Control message must be a JSON object');
  }
  if (typeof parsed.type !== 'string') {
    throw new ProtocolError('INVALID_MESSAGE', 'Control message missing string "type" field');
  }
  return parsed;
}

function validatePlayerSummary(value: unknown): PlayerSlotSummary {
  if (!isRecord(value)) {
    throw new ProtocolError('INVALID_MESSAGE', 'Invalid player summary entry');
  }
  if (!isSlotIndex(value.slot)) {
    throw new ProtocolError('INVALID_MESSAGE', 'Player summary has invalid slot index');
  }
  if (!isSlotState(value.state)) {
    throw new ProtocolError('INVALID_MESSAGE', 'Player summary has invalid state');
  }
  if (value.nickname !== null && typeof value.nickname !== 'string') {
    throw new ProtocolError('INVALID_MESSAGE', 'Player summary has invalid nickname');
  }
  if (value.clientType !== null && !isClientType(value.clientType)) {
    throw new ProtocolError('INVALID_MESSAGE', 'Player summary has invalid clientType');
  }
  if (value.rttMs !== null && !isFiniteNumber(value.rttMs)) {
    throw new ProtocolError('INVALID_MESSAGE', 'Player summary has invalid rttMs');
  }

  return {
    slot: value.slot,
    state: value.state,
    nickname: value.nickname,
    clientType: value.clientType,
    rttMs: value.rttMs,
  };
}

function validatePlayersArray(value: unknown): PlayerSlotSummary[] {
  if (!Array.isArray(value)) {
    throw new ProtocolError('INVALID_MESSAGE', 'Expected "players" to be an array');
  }
  return value.map(validatePlayerSummary);
}

export function serializeControlMessage(msg: ControlMessage): string {
  return JSON.stringify(msg);
}

export function parseClientControlMessage(raw: string): ClientControlMessage {
  const obj = parseJsonObject(raw);

  switch (obj.type) {
    case 'hello': {
      if (
        !isFiniteNumber(obj.protocolVersion) ||
        !Number.isInteger(obj.protocolVersion) ||
        !isNonEmptyString(obj.deviceId) ||
        typeof obj.nickname !== 'string' ||
        !isClientType(obj.clientType)
      ) {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "hello" message payload');
      }
      if (obj.userAgent !== undefined && typeof obj.userAgent !== 'string') {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "hello" userAgent field');
      }
      return {
        type: 'hello',
        protocolVersion: obj.protocolVersion,
        deviceId: obj.deviceId,
        nickname: obj.nickname,
        clientType: obj.clientType,
        ...(obj.userAgent !== undefined ? { userAgent: obj.userAgent } : {}),
      };
    }
    case 'ping': {
      if (!isFiniteNumber(obj.ts)) {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "ping" message ts');
      }
      return { type: 'ping', ts: obj.ts };
    }
    case 'pong': {
      if (!isFiniteNumber(obj.ts)) {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "pong" message ts');
      }
      return { type: 'pong', ts: obj.ts };
    }
    default:
      throw new ProtocolError('INVALID_MESSAGE', `Unknown client message type: "${obj.type}"`);
  }
}

export function parseServerControlMessage(raw: string): ServerControlMessage {
  const obj = parseJsonObject(raw);

  switch (obj.type) {
    case 'welcome': {
      if (
        !isFiniteNumber(obj.protocolVersion) ||
        !Number.isInteger(obj.protocolVersion) ||
        !isSlotIndex(obj.slot) ||
        typeof obj.roomLocked !== 'boolean' ||
        typeof obj.serverVersion !== 'string' ||
        typeof obj.previewMode !== 'boolean' ||
        !isFiniteNumber(obj.gracePeriodMs)
      ) {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "welcome" message payload');
      }
      return {
        type: 'welcome',
        protocolVersion: obj.protocolVersion,
        slot: obj.slot,
        roomLocked: obj.roomLocked,
        players: validatePlayersArray(obj.players),
        serverVersion: obj.serverVersion,
        previewMode: obj.previewMode,
        gracePeriodMs: obj.gracePeriodMs,
      };
    }
    case 'slot_update': {
      if (!isSlotIndex(obj.slot)) {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "slot_update" slot');
      }
      return {
        type: 'slot_update',
        slot: obj.slot,
        players: validatePlayersArray(obj.players),
      };
    }
    case 'ping': {
      if (!isFiniteNumber(obj.ts)) {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "ping" message ts');
      }
      return { type: 'ping', ts: obj.ts };
    }
    case 'pong': {
      if (!isFiniteNumber(obj.ts)) {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "pong" message ts');
      }
      return { type: 'pong', ts: obj.ts };
    }
    case 'kick': {
      if (typeof obj.reason !== 'string') {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "kick" message reason');
      }
      return { type: 'kick', reason: obj.reason };
    }
    case 'room_lock': {
      if (typeof obj.locked !== 'boolean') {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "room_lock" message locked field');
      }
      return { type: 'room_lock', locked: obj.locked };
    }
    case 'error': {
      if (!isErrorCode(obj.code) || typeof obj.message !== 'string') {
        throw new ProtocolError('INVALID_MESSAGE', 'Invalid "error" message payload');
      }
      return { type: 'error', code: obj.code, message: obj.message };
    }
    default:
      throw new ProtocolError('INVALID_MESSAGE', `Unknown server message type: "${obj.type}"`);
  }
}
