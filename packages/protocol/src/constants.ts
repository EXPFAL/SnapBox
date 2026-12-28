export const PROTOCOL_VERSION = 1;

export const MSG_TYPE_INPUT = 0x01;
export const MSG_TYPE_RUMBLE = 0x02;

export const INPUT_FRAME_BYTE_LENGTH = 18;
export const RUMBLE_FRAME_BYTE_LENGTH = 4;

export const INPUT_FLAG_FORCE_NEUTRAL = 0x01;
export const LED_UNASSIGNED = 0xff;

export const MAX_SLOTS = 4;
export const DEFAULT_GRACE_PERIOD_MS = 60_000;

export const ButtonMask = {
  DPAD_UP: 0x0001,
  DPAD_DOWN: 0x0002,
  DPAD_LEFT: 0x0004,
  DPAD_RIGHT: 0x0008,
  START: 0x0010,
  BACK: 0x0020,
  LEFT_THUMB: 0x0040,
  RIGHT_THUMB: 0x0080,
  LEFT_SHOULDER: 0x0100,
  RIGHT_SHOULDER: 0x0200,
  GUIDE: 0x0400,
  A: 0x1000,
  B: 0x2000,
  X: 0x4000,
  Y: 0x8000,
} as const;

export type ButtonMaskKey = keyof typeof ButtonMask;

export interface SlotTheme {
  readonly slot: 0 | 1 | 2 | 3;
  readonly label: '1P' | '2P' | '3P' | '4P';
  readonly color: string;
  readonly accentName: string;
}

export const SLOT_THEMES: readonly [SlotTheme, SlotTheme, SlotTheme, SlotTheme] = [
  { slot: 0, label: '1P', color: '#22C55E', accentName: 'green' },
  { slot: 1, label: '2P', color: '#3B82F6', accentName: 'blue' },
  { slot: 2, label: '3P', color: '#F59E0B', accentName: 'amber' },
  { slot: 3, label: '4P', color: '#A855F7', accentName: 'purple' },
] as const;
