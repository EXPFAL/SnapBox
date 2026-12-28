import { ButtonMask, type ButtonMaskKey } from '@snapbox/protocol';
import type { StickMode } from './layouts.js';

export type LayoutEngineKind = 'classic' | 'mobile_hud';

export type XboxInputTarget =
  | { kind: 'button'; button: ButtonMaskKey }
  | { kind: 'trigger'; side: 'left' | 'right' }
  | { kind: 'combo'; buttons: ButtonMaskKey[]; triggers?: Array<'left' | 'right'> };

export type SlotVisualTier = 'primary' | 'secondary' | 'auxiliary' | 'mini';

export type SlotLabelMode = 'dual' | 'xbox_only' | 'label_only';

export type SlotAccentStyle = 'xbox' | 'player' | 'neutral';

export interface CustomButtonSlot {
  id: string;
  x: number;
  y: number;
  tier: SlotVisualTier;
  scale: number;
  visible: boolean;
  binding: XboxInputTarget;
  label?: string;
  accent?: SlotAccentStyle;
  toggle?: boolean;
  dragCamera?: boolean;
}

export interface SwipeCameraConfig {
  enabled: boolean;
  sensitivity: number;
  accelerationGamma: number;
  gameDeadzoneComp: number;
  invertY: boolean;
  stopDecayMs: number;
  edgeHoldTurn: boolean;
  edgeTurnSpeed: number;
  showSwipeHalo: boolean;
}

export interface LeftStickConfig {
  mode: StickMode;
  floatingFollow: boolean;
  zoneWidthPct: number;
  anchorX: number;
  anchorY: number;
  travel: number;
  scale: number;
  outerRimSprintL3: boolean;
}

export interface MobileHudProfile {
  id: string;
  name: string;
  description: string;
  isBuiltin: boolean;
  baseBuiltinId?: string;
  labelMode: SlotLabelMode;
  leftStick: LeftStickConfig;
  swipeCamera: SwipeCameraConfig;
  slots: CustomButtonSlot[];
  updatedAt: number;
}

export interface ShareProfileEnvelope {
  snapboxProfileVersion: 1;
  profile: MobileHudProfile;
}

export const VALID_BUTTON_KEYS: readonly ButtonMaskKey[] = [
  'A',
  'B',
  'X',
  'Y',
  'DPAD_UP',
  'DPAD_DOWN',
  'DPAD_LEFT',
  'DPAD_RIGHT',
  'LEFT_SHOULDER',
  'RIGHT_SHOULDER',
  'LEFT_THUMB',
  'RIGHT_THUMB',
  'START',
  'BACK',
  'GUIDE',
] as const;

const VALID_BUTTON_SET = new Set<string>(VALID_BUTTON_KEYS);

export const QUICK_PARTY_LABELS: readonly string[] = [
  '跳跃',
  '冲刺',
  '抓取',
  '互动',
  '攻击',
  '技能',
  '扔出',
  '瞄准',
  '蹲下',
  '举起',
] as const;

export const DEFAULT_SWIPE_CAMERA_CONFIG: SwipeCameraConfig = {
  enabled: true,
  sensitivity: 1.0,
  accelerationGamma: 0.82,
  gameDeadzoneComp: 0.14,
  invertY: false,
  stopDecayMs: 22,
  edgeHoldTurn: true,
  edgeTurnSpeed: 0.45,
  showSwipeHalo: true,
};

export const DEFAULT_LEFT_STICK_CONFIG: LeftStickConfig = {
  mode: 'floating',
  floatingFollow: false,
  zoneWidthPct: 45,
  anchorX: 18,
  anchorY: 64,
  travel: 54,
  scale: 1.0,
  outerRimSprintL3: false,
};

export const BUILTIN_MOBILE_PROFILE_IDS = [
  'builtin:mobile_party',
  'builtin:mobile_coop3d',
  'builtin:mobile_physics',
  'builtin:mobile_arpg',
] as const;

const RAW_BUILTIN_PROFILES: MobileHudProfile[] = [
  {
    id: 'builtin:mobile_party',
    name: '手游派对',
    description: '大跳跃主键 + 四向卫星键 + 右空白划屏转视角（胡闹厨房/糖豆人/猛兽派对）',
    isBuiltin: true,
    baseBuiltinId: 'builtin:mobile_party',
    labelMode: 'dual',
    leftStick: { ...DEFAULT_LEFT_STICK_CONFIG },
    swipeCamera: { ...DEFAULT_SWIPE_CAMERA_CONFIG },
    updatedAt: 0,
    slots: [
      { id: 'jump', x: 86, y: 74, tier: 'primary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'A' }, label: '跳跃', accent: 'xbox' },
      { id: 'dash', x: 72, y: 80, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'B' }, label: '冲刺', accent: 'xbox' },
      { id: 'interact', x: 73, y: 58, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'X' }, label: '互动', accent: 'xbox' },
      { id: 'item', x: 83, y: 44, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'Y' }, label: '道具', accent: 'xbox' },
      { id: 'grab_rt', x: 93, y: 50, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'trigger', side: 'right' }, label: '抓取', accent: 'neutral' },
      { id: 'lt_aux', x: 10, y: 24, tier: 'auxiliary', scale: 1.05, visible: true, binding: { kind: 'trigger', side: 'left' }, label: '左手', accent: 'neutral' },
      { id: 'lb_aux', x: 22, y: 16, tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'LB' as ButtonMaskKey }, label: '辅助', accent: 'neutral' },
      { id: 'back', x: 44, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'BACK' }, label: '视角', accent: 'neutral' },
      { id: 'start', x: 56, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'START' }, label: '菜单', accent: 'neutral' },
    ],
  },
  {
    id: 'builtin:mobile_coop3d',
    name: '双人 3D 合作',
    description: '技能 RT 支持按住拖动同步转视角（双人成行/双影奇境）',
    isBuiltin: true,
    baseBuiltinId: 'builtin:mobile_coop3d',
    labelMode: 'dual',
    leftStick: { ...DEFAULT_LEFT_STICK_CONFIG },
    swipeCamera: { ...DEFAULT_SWIPE_CAMERA_CONFIG },
    updatedAt: 0,
    slots: [
      { id: 'jump', x: 86, y: 74, tier: 'primary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'A' }, label: '跳跃', accent: 'xbox' },
      { id: 'dash', x: 72, y: 80, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'X' }, label: '冲刺', accent: 'xbox' },
      { id: 'interact', x: 73, y: 58, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'B' }, label: '互动', accent: 'xbox' },
      { id: 'skill_rt', x: 84, y: 44, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'trigger', side: 'right' }, label: '技能', accent: 'neutral', dragCamera: true },
      { id: 'special', x: 93, y: 52, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'Y' }, label: '特殊', accent: 'xbox' },
      { id: 'lt_aim', x: 11, y: 26, tier: 'auxiliary', scale: 1.05, visible: true, binding: { kind: 'trigger', side: 'left' }, label: '瞄准', accent: 'neutral' },
      { id: 'lb_aux', x: 23, y: 17, tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'LEFT_SHOULDER' }, label: '副技', accent: 'neutral' },
      { id: 'rb_aux', x: 92, y: 26, tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'RIGHT_SHOULDER' }, label: '右辅', accent: 'neutral' },
      { id: 'back', x: 44, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'BACK' }, label: '视角', accent: 'neutral' },
      { id: 'start', x: 56, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'START' }, label: '菜单', accent: 'neutral' },
    ],
  },
  {
    id: 'builtin:mobile_physics',
    name: '物理搞笑 / 抓握',
    description: '双手 LT/RT 抓握顺手，可按需开启锁定模式（人类一败涂地/猛兽派对）',
    isBuiltin: true,
    baseBuiltinId: 'builtin:mobile_physics',
    labelMode: 'dual',
    leftStick: { ...DEFAULT_LEFT_STICK_CONFIG },
    swipeCamera: { ...DEFAULT_SWIPE_CAMERA_CONFIG },
    updatedAt: 0,
    slots: [
      { id: 'grab_l', x: 12, y: 28, tier: 'secondary', scale: 1.1, visible: true, binding: { kind: 'trigger', side: 'left' }, label: '左抓', accent: 'neutral', toggle: false },
      { id: 'jump', x: 86, y: 74, tier: 'primary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'A' }, label: '跳跃', accent: 'xbox' },
      { id: 'grab_r', x: 73, y: 60, tier: 'secondary', scale: 1.05, visible: true, binding: { kind: 'trigger', side: 'right' }, label: '右抓', accent: 'neutral', toggle: false },
      { id: 'punch', x: 72, y: 82, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'X' }, label: '出拳', accent: 'xbox' },
      { id: 'headbutt', x: 84, y: 46, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'B' }, label: '头槌', accent: 'xbox' },
      { id: 'lift', x: 93, y: 52, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'Y' }, label: '举起', accent: 'xbox' },
      { id: 'back', x: 44, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'BACK' }, label: '复位', accent: 'neutral' },
      { id: 'start', x: 56, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'START' }, label: '菜单', accent: 'neutral' },
    ],
  },
  {
    id: 'builtin:mobile_arpg',
    name: '动作探索',
    description: '扇形技能盘 + 右上紧凑方向键列 + LT 拖动瞄准（原神/鸣潮/黑神话）',
    isBuiltin: true,
    baseBuiltinId: 'builtin:mobile_arpg',
    labelMode: 'dual',
    leftStick: { ...DEFAULT_LEFT_STICK_CONFIG },
    swipeCamera: { ...DEFAULT_SWIPE_CAMERA_CONFIG },
    updatedAt: 0,
    slots: [
      { id: 'attack', x: 86, y: 74, tier: 'primary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'X' }, label: '普攻', accent: 'xbox' },
      { id: 'dodge', x: 72, y: 80, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'B' }, label: '闪避', accent: 'xbox' },
      { id: 'jump', x: 73, y: 58, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'A' }, label: '跳跃', accent: 'xbox' },
      { id: 'skill', x: 83, y: 44, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'trigger', side: 'right' }, label: '战技', accent: 'neutral' },
      { id: 'burst', x: 93, y: 50, tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'Y' }, label: '大招', accent: 'xbox' },
      { id: 'dpad_up', x: 94, y: 14, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'DPAD_UP' }, label: '上', accent: 'neutral' },
      { id: 'dpad_right', x: 94, y: 23, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'DPAD_RIGHT' }, label: '右', accent: 'neutral' },
      { id: 'dpad_down', x: 94, y: 32, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'DPAD_DOWN' }, label: '下', accent: 'neutral' },
      { id: 'dpad_left', x: 86, y: 23, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'DPAD_LEFT' }, label: '左', accent: 'neutral' },
      { id: 'lt_aim', x: 10, y: 22, tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'trigger', side: 'left' }, label: '瞄准', accent: 'neutral', dragCamera: true },
      { id: 'lb_aux', x: 22, y: 14, tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'LEFT_SHOULDER' }, label: '锁敌', accent: 'neutral' },
      { id: 'rb_aux', x: 74, y: 34, tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'RIGHT_SHOULDER' }, label: '重击', accent: 'neutral' },
      { id: 'back', x: 44, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'BACK' }, label: '地图', accent: 'neutral' },
      { id: 'start', x: 56, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'START' }, label: '菜单', accent: 'neutral' },
    ],
  },
];

// Fix accidental 'LB' literal in party template above cleanly using LEFT_SHOULDER.
RAW_BUILTIN_PROFILES[0].slots[6].binding = { kind: 'button', button: 'LEFT_SHOULDER' };

export const BUILTIN_MOBILE_PROFILES: readonly MobileHudProfile[] = RAW_BUILTIN_PROFILES;

function clampNum(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function cloneMobileProfile(profile: MobileHudProfile): MobileHudProfile {
  return {
    ...profile,
    leftStick: { ...profile.leftStick },
    swipeCamera: { ...profile.swipeCamera },
    slots: profile.slots.map((s) => ({
      ...s,
      binding:
        s.binding.kind === 'combo'
          ? {
              kind: 'combo',
              buttons: [...s.binding.buttons],
              ...(s.binding.triggers ? { triggers: [...s.binding.triggers] } : {}),
            }
          : { ...s.binding },
    })),
  };
}

export function getBuiltinMobileProfile(id: string): MobileHudProfile {
  const found =
    BUILTIN_MOBILE_PROFILES.find((p) => p.id === id) ?? BUILTIN_MOBILE_PROFILES[0];
  return cloneMobileProfile(found);
}

export function getEffectiveMobileProfile(
  profileId: string,
  customProfiles: Record<string, MobileHudProfile>,
): MobileHudProfile {
  const override = customProfiles[profileId];
  if (override) return cloneMobileProfile(override);
  return getBuiltinMobileProfile(profileId);
}

export function truncateLabel(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return Array.from(trimmed).slice(0, 4).join('');
}

function isValidTier(value: unknown): value is SlotVisualTier {
  return value === 'primary' || value === 'secondary' || value === 'auxiliary' || value === 'mini';
}

function isValidLabelMode(value: unknown): value is SlotLabelMode {
  return value === 'dual' || value === 'xbox_only' || value === 'label_only';
}

function isValidAccent(value: unknown): value is SlotAccentStyle {
  return value === 'xbox' || value === 'player' || value === 'neutral';
}

export function sanitizeXboxInputTarget(raw: unknown): XboxInputTarget | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.kind === 'button' && typeof obj.button === 'string' && VALID_BUTTON_SET.has(obj.button)) {
    return { kind: 'button', button: obj.button as ButtonMaskKey };
  }
  if (obj.kind === 'trigger' && (obj.side === 'left' || obj.side === 'right')) {
    return { kind: 'trigger', side: obj.side };
  }
  if (obj.kind === 'combo' && Array.isArray(obj.buttons)) {
    const buttons: ButtonMaskKey[] = [];
    const seen = new Set<string>();
    for (const b of obj.buttons) {
      if (typeof b === 'string' && VALID_BUTTON_SET.has(b) && !seen.has(b)) {
        seen.add(b);
        buttons.push(b as ButtonMaskKey);
        if (buttons.length >= 4) break;
      }
    }
    const triggers: Array<'left' | 'right'> = [];
    if (Array.isArray(obj.triggers)) {
      for (const t of obj.triggers) {
        if ((t === 'left' || t === 'right') && !triggers.includes(t)) {
          triggers.push(t);
        }
      }
    }
    if (buttons.length === 0 && triggers.length === 0) {
      return null;
    }
    if (buttons.length === 0 && triggers.length === 1) {
      return { kind: 'trigger', side: triggers[0] };
    }
    return {
      kind: 'combo',
      buttons,
      ...(triggers.length > 0 ? { triggers } : {}),
    };
  }
  return null;
}

export function sanitizeSwipeCameraConfig(
  raw: unknown,
  fallback: SwipeCameraConfig = DEFAULT_SWIPE_CAMERA_CONFIG,
): SwipeCameraConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : fallback.enabled,
    sensitivity: round2(clampNum(obj.sensitivity as number, 0.4, 2.5, fallback.sensitivity)),
    accelerationGamma: round2(
      clampNum(obj.accelerationGamma as number, 0.6, 1.3, fallback.accelerationGamma),
    ),
    gameDeadzoneComp: round2(
      clampNum(obj.gameDeadzoneComp as number, 0, 0.3, fallback.gameDeadzoneComp),
    ),
    invertY: typeof obj.invertY === 'boolean' ? obj.invertY : fallback.invertY,
    stopDecayMs: Math.round(clampNum(obj.stopDecayMs as number, 10, 60, fallback.stopDecayMs)),
    edgeHoldTurn: typeof obj.edgeHoldTurn === 'boolean' ? obj.edgeHoldTurn : fallback.edgeHoldTurn,
    edgeTurnSpeed: round2(
      clampNum(obj.edgeTurnSpeed as number, 0.2, 0.8, fallback.edgeTurnSpeed),
    ),
    showSwipeHalo:
      typeof obj.showSwipeHalo === 'boolean' ? obj.showSwipeHalo : fallback.showSwipeHalo,
  };
}

export function sanitizeLeftStickConfig(
  raw: unknown,
  fallback: LeftStickConfig = DEFAULT_LEFT_STICK_CONFIG,
): LeftStickConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    mode: obj.mode === 'fixed' || obj.mode === 'floating' ? obj.mode : fallback.mode,
    floatingFollow:
      typeof obj.floatingFollow === 'boolean' ? obj.floatingFollow : fallback.floatingFollow,
    zoneWidthPct: Math.round(clampNum(obj.zoneWidthPct as number, 30, 55, fallback.zoneWidthPct)),
    anchorX: round1(clampNum(obj.anchorX as number, 5, 50, fallback.anchorX)),
    anchorY: round1(clampNum(obj.anchorY as number, 15, 92, fallback.anchorY)),
    travel: Math.round(clampNum(obj.travel as number, 38, 72, fallback.travel)),
    scale: round2(clampNum(obj.scale as number, 0.65, 1.6, fallback.scale)),
    outerRimSprintL3:
      typeof obj.outerRimSprintL3 === 'boolean'
        ? obj.outerRimSprintL3
        : fallback.outerRimSprintL3,
  };
}

export function sanitizeMobileProfile(
  raw: unknown,
  fallback?: MobileHudProfile,
): MobileHudProfile | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (!Array.isArray(obj.slots) || obj.slots.length === 0) return null;

  const base = fallback ?? getBuiltinMobileProfile('builtin:mobile_party');
  const slots: CustomButtonSlot[] = [];
  const usedIds = new Set<string>();

  for (const rawSlot of obj.slots) {
    if (slots.length >= 24) break;
    if (!rawSlot || typeof rawSlot !== 'object' || Array.isArray(rawSlot)) continue;
    const s = rawSlot as Record<string, unknown>;
    const binding = sanitizeXboxInputTarget(s.binding);
    if (!binding) continue;

    let id = typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `slot_${slots.length + 1}`;
    let suffix = 2;
    const baseId = id;
    while (usedIds.has(id)) {
      id = `${baseId}_${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);

    const label = truncateLabel(typeof s.label === 'string' ? s.label : undefined);
    slots.push({
      id,
      x: round1(clampNum(s.x as number, 5, 95, 50)),
      y: round1(clampNum(s.y as number, 5, 95, 50)),
      tier: isValidTier(s.tier) ? s.tier : 'secondary',
      scale: round2(clampNum(s.scale as number, 0.65, 1.6, 1.0)),
      visible: typeof s.visible === 'boolean' ? s.visible : true,
      binding,
      ...(label ? { label } : {}),
      accent: isValidAccent(s.accent) ? s.accent : 'xbox',
      ...(typeof s.toggle === 'boolean' ? { toggle: s.toggle } : {}),
      ...(typeof s.dragCamera === 'boolean' ? { dragCamera: s.dragCamera } : {}),
    });
  }

  if (slots.length === 0) return null;

  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? Array.from(obj.name.trim()).slice(0, 20).join('')
      : base.name;
  const description =
    typeof obj.description === 'string'
      ? Array.from(obj.description.trim()).slice(0, 60).join('')
      : base.description;

  return {
    id: obj.id.trim(),
    name,
    description,
    isBuiltin: typeof obj.isBuiltin === 'boolean' ? obj.isBuiltin : obj.id.startsWith('builtin:'),
    ...(typeof obj.baseBuiltinId === 'string' && obj.baseBuiltinId.trim()
      ? { baseBuiltinId: obj.baseBuiltinId.trim() }
      : {}),
    labelMode: isValidLabelMode(obj.labelMode) ? obj.labelMode : base.labelMode,
    leftStick: sanitizeLeftStickConfig(obj.leftStick, base.leftStick),
    swipeCamera: sanitizeSwipeCameraConfig(obj.swipeCamera, base.swipeCamera),
    slots,
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
  };
}

export function singleButtonLabel(key: ButtonMaskKey): string {
  switch (key) {
    case 'DPAD_UP':
      return '↑';
    case 'DPAD_DOWN':
      return '↓';
    case 'DPAD_LEFT':
      return '←';
    case 'DPAD_RIGHT':
      return '→';
    case 'LEFT_SHOULDER':
      return 'LB';
    case 'RIGHT_SHOULDER':
      return 'RB';
    case 'LEFT_THUMB':
      return 'L3';
    case 'RIGHT_THUMB':
      return 'R3';
    case 'START':
      return 'Start';
    case 'BACK':
      return 'Back';
    case 'GUIDE':
      return 'Xbox';
    default:
      return key;
  }
}

export function formatBindingShortLabel(binding: XboxInputTarget): string {
  if (binding.kind === 'button') {
    return singleButtonLabel(binding.button);
  }
  if (binding.kind === 'trigger') {
    return binding.side === 'left' ? 'LT' : 'RT';
  }
  const parts: string[] = [
    ...binding.buttons.map(singleButtonLabel),
    ...(binding.triggers?.map((t) => (t === 'left' ? 'LT' : 'RT')) ?? []),
  ];
  const joined = parts.join('+');
  return joined.length <= 7 ? joined : 'CMB';
}

export function getBindingXboxColor(binding: XboxInputTarget): string | null {
  if (binding.kind !== 'button') return null;
  switch (binding.button) {
    case 'A':
      return '#4ade80';
    case 'B':
      return '#f87171';
    case 'X':
      return '#38bdf8';
    case 'Y':
      return '#facc15';
    default:
      return null;
  }
}

export function targetToBitmask(target: XboxInputTarget): { buttons: number; lt: number; rt: number } {
  let buttons = 0;
  let lt = 0;
  let rt = 0;
  if (target.kind === 'button') {
    buttons |= ButtonMask[target.button];
  } else if (target.kind === 'trigger') {
    if (target.side === 'left') lt = 1;
    else rt = 1;
  } else {
    for (const k of target.buttons) {
      buttons |= ButtonMask[k];
    }
    if (target.triggers) {
      for (const side of target.triggers) {
        if (side === 'left') lt = 1;
        else rt = 1;
      }
    }
  }
  return { buttons, lt, rt };
}

export function generateSlotId(existing: readonly CustomButtonSlot[]): string {
  const used = new Set(existing.map((s) => s.id));
  for (let i = 0; i < 64; i += 1) {
    const candidate = `slot_${Date.now().toString(36).slice(-4)}_${i}`;
    if (!used.has(candidate)) return candidate;
  }
  return `slot_${Math.random().toString(36).slice(2, 8)}`;
}

export function findSmartSlotPosition(
  existingSlots: readonly CustomButtonSlot[],
  zoneWidthPct: number,
): { x: number; y: number } {
  const minX = Math.max(50, zoneWidthPct + 6);
  const candidates: Array<{ x: number; y: number }> = [
    { x: 64, y: 42 },
    { x: 64, y: 66 },
    { x: 75, y: 34 },
    { x: 60, y: 24 },
    { x: 86, y: 28 },
    { x: 60, y: 84 },
    { x: 78, y: 88 },
    { x: 92, y: 32 },
  ];
  let best = { x: Math.max(minX, 64), y: 48 };
  let bestMinDist = -1;

  for (const c of candidates) {
    const cx = Math.max(minX, Math.min(93, c.x));
    const minDist = existingSlots.reduce((acc, s) => {
      if (!s.visible) return acc;
      return Math.min(acc, Math.hypot(s.x - cx, s.y - c.y));
    }, Infinity);
    if (minDist > bestMinDist) {
      bestMinDist = minDist;
      best = { x: round1(cx), y: c.y };
    }
  }
  return best;
}

export function pickUnusedBinding(existingSlots: readonly CustomButtonSlot[]): XboxInputTarget {
  const used = new Set<string>();
  for (const slot of existingSlots) {
    if (slot.binding.kind === 'button') used.add(`btn:${slot.binding.button}`);
    if (slot.binding.kind === 'trigger') used.add(`trg:${slot.binding.side}`);
  }
  const order: XboxInputTarget[] = [
    { kind: 'button', button: 'RIGHT_SHOULDER' },
    { kind: 'button', button: 'LEFT_SHOULDER' },
    { kind: 'trigger', side: 'right' },
    { kind: 'trigger', side: 'left' },
    { kind: 'button', button: 'Y' },
    { kind: 'button', button: 'X' },
    { kind: 'button', button: 'B' },
    { kind: 'button', button: 'A' },
    { kind: 'button', button: 'DPAD_UP' },
    { kind: 'button', button: 'DPAD_RIGHT' },
    { kind: 'button', button: 'DPAD_DOWN' },
    { kind: 'button', button: 'DPAD_LEFT' },
    { kind: 'button', button: 'LEFT_THUMB' },
    { kind: 'button', button: 'RIGHT_THUMB' },
    { kind: 'button', button: 'GUIDE' },
  ];
  for (const candidate of order) {
    const key =
      candidate.kind === 'button'
        ? `btn:${candidate.button}`
        : candidate.kind === 'trigger'
          ? `trg:${candidate.side}`
          : '';
    if (key && !used.has(key)) return candidate;
  }
  return { kind: 'button', button: 'A' };
}

export function createBlankMobileProfile(name = '我的自定义布局'): MobileHudProfile {
  return {
    id: `user:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: Array.from(name.trim() || '自定义布局').slice(0, 20).join(''),
    description: '从零创建的个性化手游布局',
    isBuiltin: false,
    labelMode: 'dual',
    leftStick: { ...DEFAULT_LEFT_STICK_CONFIG },
    swipeCamera: { ...DEFAULT_SWIPE_CAMERA_CONFIG },
    updatedAt: Date.now(),
    slots: [
      { id: 'jump', x: 86, y: 74, tier: 'primary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'A' }, label: '主按键', accent: 'xbox' },
      { id: 'back', x: 44, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'BACK' }, label: '视角', accent: 'neutral' },
      { id: 'start', x: 56, y: 11, tier: 'mini', scale: 0.95, visible: true, binding: { kind: 'button', button: 'START' }, label: '菜单', accent: 'neutral' },
    ],
  };
}

export function duplicateMobileProfile(source: MobileHudProfile, newName?: string): MobileHudProfile {
  const copy = cloneMobileProfile(source);
  copy.id = `user:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  copy.isBuiltin = false;
  copy.baseBuiltinId = source.isBuiltin ? source.id : source.baseBuiltinId;
  copy.name = Array.from((newName ?? `${source.name} 副本`).trim()).slice(0, 20).join('');
  copy.updatedAt = Date.now();
  return copy;
}

export function exportProfileToJson(profile: MobileHudProfile): string {
  const envelope: ShareProfileEnvelope = {
    snapboxProfileVersion: 1,
    profile: cloneMobileProfile(profile),
  };
  return JSON.stringify(envelope, null, 2);
}

export function importProfileFromJson(raw: string): MobileHudProfile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('布局 JSON 格式无效');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('布局内容必须是 JSON 对象');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.snapboxProfileVersion !== 1) {
    throw new Error('不支持的分享方案版本');
  }
  const sanitized = sanitizeMobileProfile(obj.profile);
  if (!sanitized) {
    throw new Error('方案字段校验失败或不包含有效按键');
  }
  return {
    ...sanitized,
    id: `user:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    isBuiltin: false,
    updatedAt: Date.now(),
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSharePayload(profile: MobileHudProfile): string {
  const compact = JSON.stringify({
    snapboxProfileVersion: 1,
    profile: cloneMobileProfile(profile),
  });
  const bytes = new TextEncoder().encode(compact);
  return bytesToBase64Url(bytes);
}

export function decodeSharePayload(encoded: string): MobileHudProfile {
  try {
    const bytes = base64UrlToBytes(encoded.trim());
    const json = new TextDecoder().decode(bytes);
    return importProfileFromJson(json);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('布局')) {
      throw err;
    }
    throw new Error('分享链接编码无效或已损坏');
  }
}

export function extractSharePayloadFromInput(input: string): MobileHudProfile {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('请粘贴方案 JSON 或分享链接');
  }
  if (trimmed.startsWith('{')) {
    return importProfileFromJson(trimmed);
  }
  try {
    const url = new URL(trimmed);
    const param = url.searchParams.get('profile');
    if (param) return decodeSharePayload(param);
  } catch {
    // Not a full URL; try decoding directly as Base64Url payload.
  }
  return decodeSharePayload(trimmed);
}
