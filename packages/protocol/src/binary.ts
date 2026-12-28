import {
  INPUT_FRAME_BYTE_LENGTH,
  MSG_TYPE_INPUT,
  MSG_TYPE_RUMBLE,
  RUMBLE_FRAME_BYTE_LENGTH,
} from './constants.js';
import { ProtocolError, type InputState, type RumbleFeedback } from './types.js';

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const rounded = Math.round(value);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function toDataView(data: ArrayBuffer | ArrayBufferView): DataView {
  if (data instanceof ArrayBuffer) {
    return new DataView(data);
  }
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

/**
 * Normalize an analog stick axis value from [-1, 1] to i16 [-32768, 32767].
 * Non-finite values (NaN / Infinity) are safely mapped to 0.
 */
export function normalizeAxisToI16(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const clamped = Math.max(-1, Math.min(1, value));
  if (clamped < 0) {
    return Math.round(clamped * 32768);
  }
  return Math.round(clamped * 32767);
}

/**
 * Normalize a trigger value from [0, 1] to u8 [0, 255].
 * Non-finite values (NaN / Infinity) are safely mapped to 0.
 */
export function normalizeTriggerToU8(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(1, value));
  return Math.round(clamped * 255);
}

/**
 * Compare two wrapping u16 sequence numbers using half-range modular arithmetic.
 * Returns true if `incoming` is strictly newer than `previous`.
 */
export function isNewerSeq(incoming: number, previous: number): boolean {
  const diff = (incoming - previous) & 0xffff;
  return diff > 0 && diff < 0x8000;
}

/**
 * Encode an InputState into an 18-byte Little-Endian frame (msgType 0x01).
 * Pass an optional reusable `target` buffer (>= 18 bytes) for zero-allocation encoding.
 */
export function encodeInputFrame(state: InputState, target?: Uint8Array): Uint8Array {
  if (target && target.byteLength < INPUT_FRAME_BYTE_LENGTH) {
    throw new ProtocolError(
      'INVALID_MESSAGE',
      `Target buffer too small for input frame: expected >= ${INPUT_FRAME_BYTE_LENGTH}, got ${target.byteLength}`,
    );
  }
  const buf = target ?? new Uint8Array(INPUT_FRAME_BYTE_LENGTH);
  const view = new DataView(buf.buffer, buf.byteOffset, INPUT_FRAME_BYTE_LENGTH);

  view.setUint8(0, MSG_TYPE_INPUT);
  view.setUint16(1, state.seq & 0xffff, true);
  view.setUint16(3, state.buttons & 0xffff, true);
  view.setUint8(5, clampInt(state.lt, 0, 255));
  view.setUint8(6, clampInt(state.rt, 0, 255));
  view.setInt16(7, clampInt(state.lx, -32768, 32767), true);
  view.setInt16(9, clampInt(state.ly, -32768, 32767), true);
  view.setInt16(11, clampInt(state.rx, -32768, 32767), true);
  view.setInt16(13, clampInt(state.ry, -32768, 32767), true);
  view.setUint8(15, state.flags & 0xff);
  view.setUint16(16, 0, true);

  return buf.byteLength === INPUT_FRAME_BYTE_LENGTH
    ? buf
    : buf.subarray(0, INPUT_FRAME_BYTE_LENGTH);
}

/**
 * Decode an 18-byte Little-Endian input frame (msgType 0x01).
 */
export function decodeInputFrame(data: ArrayBuffer | ArrayBufferView): InputState {
  const view = toDataView(data);
  if (view.byteLength !== INPUT_FRAME_BYTE_LENGTH) {
    throw new ProtocolError(
      'INVALID_MESSAGE',
      `Invalid input frame length: expected ${INPUT_FRAME_BYTE_LENGTH}, got ${view.byteLength}`,
    );
  }
  const msgType = view.getUint8(0);
  if (msgType !== MSG_TYPE_INPUT) {
    throw new ProtocolError(
      'INVALID_MESSAGE',
      `Invalid input frame msgType: expected 0x01, got 0x${msgType.toString(16).padStart(2, '0')}`,
    );
  }

  return {
    seq: view.getUint16(1, true),
    buttons: view.getUint16(3, true),
    lt: view.getUint8(5),
    rt: view.getUint8(6),
    lx: view.getInt16(7, true),
    ly: view.getInt16(9, true),
    rx: view.getInt16(11, true),
    ry: view.getInt16(13, true),
    flags: view.getUint8(15),
  };
}

/**
 * Encode a RumbleFeedback payload into a 4-byte Little-Endian frame (msgType 0x02).
 */
export function encodeRumbleFrame(feedback: RumbleFeedback, target?: Uint8Array): Uint8Array {
  if (target && target.byteLength < RUMBLE_FRAME_BYTE_LENGTH) {
    throw new ProtocolError(
      'INVALID_MESSAGE',
      `Target buffer too small for rumble frame: expected >= ${RUMBLE_FRAME_BYTE_LENGTH}, got ${target.byteLength}`,
    );
  }
  const buf = target ?? new Uint8Array(RUMBLE_FRAME_BYTE_LENGTH);
  const view = new DataView(buf.buffer, buf.byteOffset, RUMBLE_FRAME_BYTE_LENGTH);

  view.setUint8(0, MSG_TYPE_RUMBLE);
  view.setUint8(1, clampInt(feedback.largeMotor, 0, 255));
  view.setUint8(2, clampInt(feedback.smallMotor, 0, 255));
  view.setUint8(3, clampInt(feedback.led, 0, 255));

  return buf.byteLength === RUMBLE_FRAME_BYTE_LENGTH
    ? buf
    : buf.subarray(0, RUMBLE_FRAME_BYTE_LENGTH);
}

/**
 * Decode a 4-byte Little-Endian rumble frame (msgType 0x02).
 */
export function decodeRumbleFrame(data: ArrayBuffer | ArrayBufferView): RumbleFeedback {
  const view = toDataView(data);
  if (view.byteLength !== RUMBLE_FRAME_BYTE_LENGTH) {
    throw new ProtocolError(
      'INVALID_MESSAGE',
      `Invalid rumble frame length: expected ${RUMBLE_FRAME_BYTE_LENGTH}, got ${view.byteLength}`,
    );
  }
  const msgType = view.getUint8(0);
  if (msgType !== MSG_TYPE_RUMBLE) {
    throw new ProtocolError(
      'INVALID_MESSAGE',
      `Invalid rumble frame msgType: expected 0x02, got 0x${msgType.toString(16).padStart(2, '0')}`,
    );
  }

  return {
    largeMotor: view.getUint8(1),
    smallMotor: view.getUint8(2),
    led: view.getUint8(3),
  };
}
