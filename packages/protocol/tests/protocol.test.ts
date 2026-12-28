import { describe, expect, it } from 'vitest';
import {
  BUILTIN_GAME_CATALOG,
  ButtonMask,
  DEFAULT_GRACE_PERIOD_MS,
  INPUT_FLAG_FORCE_NEUTRAL,
  INPUT_FRAME_BYTE_LENGTH,
  LED_UNASSIGNED,
  PROTOCOL_VERSION,
  RUMBLE_FRAME_BYTE_LENGTH,
  SLOT_THEMES,
  ProtocolError,
  createNeutralInputState,
  decodeInputFrame,
  decodeRumbleFrame,
  encodeInputFrame,
  encodeRumbleFrame,
  getGameCatalogEntry,
  isNewerSeq,
  normalizeAxisToI16,
  normalizeTriggerToU8,
  parseClientControlMessage,
  parseServerControlMessage,
  resolveBuiltinSchemeId,
  serializeControlMessage,
  type InputState,
  type PlayerSlotSummary,
} from '../src/index.js';

describe('SnapBox Protocol v1 constants', () => {
  it('defines expected protocol metadata and slot themes', () => {
    expect(PROTOCOL_VERSION).toBe(1);
    expect(INPUT_FRAME_BYTE_LENGTH).toBe(18);
    expect(RUMBLE_FRAME_BYTE_LENGTH).toBe(4);
    expect(DEFAULT_GRACE_PERIOD_MS).toBe(60_000);
    expect(SLOT_THEMES.map((t) => t.color)).toEqual([
      '#22C55E',
      '#3B82F6',
      '#F59E0B',
      '#A855F7',
    ]);
  });
});

describe('Binary input frame codec (0x01)', () => {
  it('matches the cross-language reference byte vector', () => {
    const state: InputState = {
      seq: 0x1234,
      buttons: ButtonMask.A | ButtonMask.LEFT_SHOULDER | ButtonMask.DPAD_UP,
      lt: 128,
      rt: 255,
      lx: -16384,
      ly: 32767,
      rx: 0,
      ry: -32768,
      flags: INPUT_FLAG_FORCE_NEUTRAL,
    };

    const bytes = encodeInputFrame(state);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.byteLength).toBe(18);
    expect(Array.from(bytes)).toEqual([
      0x01, 0x34, 0x12, 0x01, 0x11, 0x80, 0xff, 0x00, 0xc0, 0xff, 0x7f, 0x00, 0x00, 0x00, 0x80,
      0x01, 0x00, 0x00,
    ]);

    expect(decodeInputFrame(bytes)).toEqual(state);
  });

  it('round-trips neutral and boundary values accurately', () => {
    const neutral = createNeutralInputState(0);
    expect(decodeInputFrame(encodeInputFrame(neutral))).toEqual(neutral);

    const extremes: InputState = {
      seq: 65535,
      buttons: 0xffff,
      lt: 0,
      rt: 255,
      lx: -32768,
      ly: 32767,
      rx: 32767,
      ry: -32768,
      flags: 0xff,
    };
    expect(decodeInputFrame(encodeInputFrame(extremes))).toEqual(extremes);
  });

  it('supports reusable target buffer and sliced views with non-zero byteOffset', () => {
    const backing = new Uint8Array(32).fill(0xaa);
    const slice = backing.subarray(5, 5 + INPUT_FRAME_BYTE_LENGTH);
    const state: InputState = {
      seq: 7,
      buttons: ButtonMask.Y | ButtonMask.GUIDE,
      lt: 12,
      rt: 34,
      lx: 1000,
      ly: -2000,
      rx: -3000,
      ry: 4000,
      flags: 0,
    };

    const encoded = encodeInputFrame(state, slice);
    expect(encoded.buffer).toBe(backing.buffer);
    expect(encoded.byteOffset).toBe(5);
    expect(backing[4]).toBe(0xaa);
    expect(backing[5 + INPUT_FRAME_BYTE_LENGTH]).toBe(0xaa);
    expect(decodeInputFrame(slice)).toEqual(state);
  });

  it('clamps out-of-range numeric inputs safely', () => {
    const encoded = encodeInputFrame({
      seq: 1,
      buttons: 0,
      lt: -10,
      rt: 999,
      lx: -50000,
      ly: 50000,
      rx: Number.NaN,
      ry: Number.POSITIVE_INFINITY,
      flags: 0,
    });
    expect(decodeInputFrame(encoded)).toEqual({
      seq: 1,
      buttons: 0,
      lt: 0,
      rt: 255,
      lx: -32768,
      ly: 32767,
      rx: 0,
      ry: 0,
      flags: 0,
    });
  });

  it('rejects wrong length, wrong msgType, and undersized target buffer', () => {
    expect(() => decodeInputFrame(new Uint8Array(17))).toThrow(ProtocolError);
    expect(() => decodeInputFrame(new Uint8Array(19))).toThrow(ProtocolError);

    const badType = new Uint8Array(18);
    badType[0] = 0x02;
    expect(() => decodeInputFrame(badType)).toThrow(ProtocolError);

    expect(() => encodeInputFrame(createNeutralInputState(), new Uint8Array(4))).toThrow(
      ProtocolError,
    );
  });
});

describe('Binary rumble frame codec (0x02)', () => {
  it('matches the cross-language reference byte vector', () => {
    const feedback = { largeMotor: 200, smallMotor: 64, led: 2 };
    const bytes = encodeRumbleFrame(feedback);
    expect(Array.from(bytes)).toEqual([0x02, 0xc8, 0x40, 0x02]);
    expect(decodeRumbleFrame(bytes)).toEqual(feedback);
  });

  it('supports LED_UNASSIGNED and rejects malformed frames', () => {
    const feedback = { largeMotor: 0, smallMotor: 255, led: LED_UNASSIGNED };
    expect(decodeRumbleFrame(encodeRumbleFrame(feedback))).toEqual(feedback);

    const backing = new Uint8Array(10);
    const slice = backing.subarray(3, 7);
    encodeRumbleFrame(feedback, slice);
    expect(decodeRumbleFrame(slice)).toEqual(feedback);

    expect(() => decodeRumbleFrame(new Uint8Array(3))).toThrow(ProtocolError);
    expect(() => decodeRumbleFrame(new Uint8Array([0x01, 0, 0, 0]))).toThrow(ProtocolError);
    expect(() => encodeRumbleFrame(feedback, new Uint8Array(2))).toThrow(ProtocolError);
  });
});

describe('Normalization and sequence helpers', () => {
  it('normalizes analog axes and triggers', () => {
    expect(normalizeAxisToI16(-1)).toBe(-32768);
    expect(normalizeAxisToI16(0)).toBe(0);
    expect(normalizeAxisToI16(1)).toBe(32767);
    expect(normalizeAxisToI16(-2)).toBe(-32768);
    expect(normalizeAxisToI16(2)).toBe(32767);
    expect(normalizeAxisToI16(Number.NaN)).toBe(0);

    expect(normalizeTriggerToU8(0)).toBe(0);
    expect(normalizeTriggerToU8(1)).toBe(255);
    expect(normalizeTriggerToU8(-0.5)).toBe(0);
    expect(normalizeTriggerToU8(1.5)).toBe(255);
    expect(normalizeTriggerToU8(Number.NaN)).toBe(0);
  });

  it('handles u16 sequence wrap-around and rejects stale packets', () => {
    expect(isNewerSeq(1, 0)).toBe(true);
    expect(isNewerSeq(0, 65535)).toBe(true);
    expect(isNewerSeq(5, 65535)).toBe(true);
    expect(isNewerSeq(65534, 65535)).toBe(false);
    expect(isNewerSeq(10, 10)).toBe(false);
    expect(isNewerSeq(0, 1)).toBe(false);
  });
});

describe('JSON control signaling', () => {
  const players: PlayerSlotSummary[] = [
    { slot: 0, state: 'connected', nickname: 'Alice', clientType: 'web-ios', rttMs: 3 },
    { slot: 1, state: 'empty', nickname: null, clientType: null, rttMs: null },
  ];

  it('round-trips all client control messages', () => {
    const messages = [
      {
        type: 'hello' as const,
        protocolVersion: PROTOCOL_VERSION,
        deviceId: 'dev-123',
        nickname: 'Alice',
        clientType: 'web-ios' as const,
        userAgent: 'Safari',
      },
      { type: 'ping' as const, ts: 123456 },
      { type: 'pong' as const, ts: 123456 },
    ];

    for (const msg of messages) {
      expect(parseClientControlMessage(serializeControlMessage(msg))).toEqual(msg);
    }
  });

  it('round-trips all server control messages', () => {
    const messages = [
      {
        type: 'welcome' as const,
        protocolVersion: PROTOCOL_VERSION,
        slot: 0 as const,
        roomLocked: false,
        players,
        serverVersion: '0.1.0',
        previewMode: true,
        gracePeriodMs: DEFAULT_GRACE_PERIOD_MS,
      },
      { type: 'slot_update' as const, slot: 0 as const, players },
      { type: 'ping' as const, ts: 100 },
      { type: 'pong' as const, ts: 100 },
      { type: 'kick' as const, reason: 'Host removed player' },
      { type: 'room_lock' as const, locked: true },
      { type: 'error' as const, code: 'ROOM_FULL' as const, message: 'Room is full' },
    ];

    for (const msg of messages) {
      expect(parseServerControlMessage(serializeControlMessage(msg))).toEqual(msg);
    }
  });

  it('rejects malformed or unknown control messages', () => {
    expect(() => parseClientControlMessage('{invalid')).toThrow(ProtocolError);
    expect(() => parseClientControlMessage('[]')).toThrow(ProtocolError);
    expect(() => parseClientControlMessage('{"type":"unknown"}')).toThrow(ProtocolError);
    expect(() =>
      parseClientControlMessage(
        JSON.stringify({
          type: 'hello',
          protocolVersion: 1,
          deviceId: '',
          nickname: 'Bad',
          clientType: 'web-ios',
        }),
      ),
    ).toThrow(ProtocolError);
    expect(() =>
      parseServerControlMessage(
        JSON.stringify({ type: 'error', code: 'NOT_A_CODE', message: 'boom' }),
      ),
    ).toThrow(ProtocolError);
    expect(() =>
      parseServerControlMessage(JSON.stringify({ type: 'room_lock', locked: 'yes' })),
    ).toThrow(ProtocolError);
  });
});

describe('Builtin game catalog helpers', () => {
  it('exposes the 3 unified generic modes with unique ids and shortCodes', () => {
    expect(BUILTIN_GAME_CATALOG).toHaveLength(3);
    expect(new Set(BUILTIN_GAME_CATALOG.map((g) => g.id)).size).toBe(3);
    expect(new Set(BUILTIN_GAME_CATALOG.map((g) => g.shortCode)).size).toBe(3);
    expect(BUILTIN_GAME_CATALOG.every((g) => g.category === 'mode')).toBe(true);
  });

  it('resolves ids, shortCodes, case variants, and legacy builtin ids smoothly', () => {
    expect(resolveBuiltinSchemeId('party')).toBe('builtin:party_general');
    expect(resolveBuiltinSchemeId('ACTION')).toBe('builtin:action_general');
    expect(resolveBuiltinSchemeId('builtin:classic_xbox')).toBe('builtin:classic_xbox');
    expect(resolveBuiltinSchemeId('builtin:mobile_party')).toBe('builtin:party_general');
    expect(resolveBuiltinSchemeId('builtin:game_overcooked')).toBe('builtin:party_general');
    expect(resolveBuiltinSchemeId('builtin:game_moving_out')).toBe('builtin:party_general');
    expect(resolveBuiltinSchemeId('builtin:mobile_coop3d')).toBe('builtin:action_general');
    expect(resolveBuiltinSchemeId('builtin:mobile_physics')).toBe('builtin:action_general');
    expect(resolveBuiltinSchemeId('builtin:mobile_arpg')).toBe('builtin:action_general');
    expect(resolveBuiltinSchemeId('builtin:game_it_takes_two')).toBe('builtin:action_general');
    expect(resolveBuiltinSchemeId('builtin:game_human_fall_flat')).toBe('builtin:action_general');
    expect(resolveBuiltinSchemeId('builtin:game_party_animals')).toBe('builtin:action_general');
    expect(resolveBuiltinSchemeId('unknown')).toBeNull();
    expect(resolveBuiltinSchemeId('')).toBeNull();
    expect(resolveBuiltinSchemeId(null)).toBeNull();

    expect(getGameCatalogEntry('party')?.name).toBe('横版派对');
    expect(getGameCatalogEntry('action')?.mode).toBe('action_zone');
    expect(getGameCatalogEntry('classic')?.mode).toBe('classic_xbox');
    expect(getGameCatalogEntry('nope')).toBeUndefined();
  });
});
