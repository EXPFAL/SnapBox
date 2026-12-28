import {
  ButtonMask,
  BUILTIN_GAME_CATALOG,
  resolveBuiltinSchemeId,
  type ButtonMaskKey,
  type SchemeBaseMode,
} from '@snapbox/protocol';
import type { StickMode } from './layouts.js';

export type LayoutEngineKind = 'classic' | 'mobile_hud';

export type CameraControlMode = 'off' | 'swipe' | 'right_stick';

export type SlotCornerStyle =
  | 'br_primary'
  | 'bl_wing'
  | 'tr_wing'
  | 'tl_aux'
  | 'pill'
  | 'circle';

export type SlotLatchMode = 'none' | 'toggle' | 'tap_lock';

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
  /** @deprecated Prefer latchMode */
  toggle?: boolean;
  latchMode?: SlotLatchMode;
  dragCamera?: boolean;
  widthPct?: number;
  heightPct?: number;
  cornerStyle?: SlotCornerStyle;
  stowed?: boolean;
}

export interface CameraZoneConfig {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  rightStickMode: 'floating' | 'fixed';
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
  sprintTarget?: XboxInputTarget;
}

export interface MobileHudProfile {
  id: string;
  name: string;
  description: string;
  isBuiltin: boolean;
  baseBuiltinId?: string;
  mode: SchemeBaseMode;
  cameraMode: CameraControlMode;
  cameraZone: CameraZoneConfig;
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

export interface SlotHitRect {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  isCircle: boolean;
  cx: number;
  cy: number;
  r: number;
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
  '双手抓',
  '互动',
  '切菜',
  '投掷',
  '出拳',
  '头槌',
  '瞄准',
  '技能',
  '蹲下',
] as const;

export const DEFAULT_CAMERA_ZONE_CONFIG: CameraZoneConfig = {
  leftPct: 48,
  topPct: 18.5,
  widthPct: 50,
  heightPct: 31.5,
  rightStickMode: 'floating',
};

export const DEFAULT_SWIPE_CAMERA_CONFIG: SwipeCameraConfig = {
  enabled: true,
  sensitivity: 1.0,
  accelerationGamma: 0.82,
  gameDeadzoneComp: 0.14,
  invertY: false,
  stopDecayMs: 22,
  edgeHoldTurn: false,
  edgeTurnSpeed: 0.45,
  showSwipeHalo: true,
};

export const DEFAULT_LEFT_STICK_CONFIG: LeftStickConfig = {
  mode: 'floating',
  floatingFollow: false,
  zoneWidthPct: 46,
  anchorX: 20,
  anchorY: 66,
  travel: 54,
  scale: 1.0,
  outerRimSprintL3: false,
};

export const BUILTIN_MOBILE_PROFILE_IDS = [
  'builtin:party_general',
  'builtin:action_general',
] as const;

const RAW_BUILTIN_PROFILES: MobileHudProfile[] = [
  {
    id: 'builtin:party_general',
    name: '横版派对',
    description: '大面积 ABXY 盲操热区 + 顶部 LT/LB/RB/RT 全露出，关闭右摇杆防误触',
    isBuiltin: true,
    baseBuiltinId: 'builtin:party_general',
    mode: 'party_zone',
    cameraMode: 'off',
    cameraZone: { ...DEFAULT_CAMERA_ZONE_CONFIG },
    labelMode: 'xbox_only',
    leftStick: { ...DEFAULT_LEFT_STICK_CONFIG, zoneWidthPct: 46 },
    swipeCamera: { ...DEFAULT_SWIPE_CAMERA_CONFIG, enabled: false },
    updatedAt: 0,
    slots: [
      { id: 'lt', x: 11.5, y: 10.5, widthPct: 14, heightPct: 11, cornerStyle: 'pill', tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'trigger', side: 'left' }, accent: 'neutral' },
      { id: 'lb', x: 27.5, y: 10.5, widthPct: 14, heightPct: 11, cornerStyle: 'pill', tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'LEFT_SHOULDER' }, accent: 'neutral' },
      { id: 'back', x: 43, y: 10.5, widthPct: 10, heightPct: 11, cornerStyle: 'pill', tier: 'mini', scale: 1.0, visible: true, binding: { kind: 'button', button: 'BACK' }, accent: 'neutral' },
      { id: 'start', x: 55.5, y: 10.5, widthPct: 10, heightPct: 11, cornerStyle: 'pill', tier: 'mini', scale: 1.0, visible: true, binding: { kind: 'button', button: 'START' }, accent: 'neutral' },
      { id: 'rb', x: 71.5, y: 10.5, widthPct: 14, heightPct: 11, cornerStyle: 'pill', tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'RIGHT_SHOULDER' }, accent: 'neutral' },
      { id: 'rt', x: 88.5, y: 10.5, widthPct: 16, heightPct: 11, cornerStyle: 'pill', tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'trigger', side: 'right' }, accent: 'neutral' },
      { id: 'primary_a', x: 84, y: 77, widthPct: 26, heightPct: 36, cornerStyle: 'br_primary', tier: 'primary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'A' }, accent: 'xbox' },
      { id: 'wing_x', x: 59, y: 77, widthPct: 20.5, heightPct: 36, cornerStyle: 'bl_wing', tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'X' }, accent: 'xbox' },
      { id: 'wing_b', x: 84, y: 40.5, widthPct: 26, heightPct: 31, cornerStyle: 'tr_wing', tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'B' }, accent: 'xbox' },
      { id: 'aux_y', x: 59, y: 40.5, widthPct: 20.5, heightPct: 31, cornerStyle: 'tl_aux', tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'Y' }, accent: 'xbox' },
    ],
  },
  {
    id: 'builtin:action_general',
    name: '3D 射击动作',
    description: '独立视角区/右摇杆 + 按住 RT/LT 同步拖准星 + LB/RB/L3 全露出',
    isBuiltin: true,
    baseBuiltinId: 'builtin:action_general',
    mode: 'action_zone',
    cameraMode: 'swipe',
    cameraZone: { ...DEFAULT_CAMERA_ZONE_CONFIG },
    labelMode: 'xbox_only',
    leftStick: { ...DEFAULT_LEFT_STICK_CONFIG, zoneWidthPct: 45, outerRimSprintL3: false },
    swipeCamera: { ...DEFAULT_SWIPE_CAMERA_CONFIG, enabled: true },
    updatedAt: 0,
    slots: [
      { id: 'pill_lt', x: 12, y: 10.5, widthPct: 15, heightPct: 11, cornerStyle: 'pill', tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'trigger', side: 'left' }, accent: 'neutral', dragCamera: true },
      { id: 'pill_lb', x: 28.5, y: 10.5, widthPct: 14, heightPct: 11, cornerStyle: 'pill', tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'LEFT_SHOULDER' }, accent: 'neutral' },
      { id: 'pill_l3', x: 43, y: 10.5, widthPct: 11, heightPct: 11, cornerStyle: 'pill', tier: 'mini', scale: 1.0, visible: true, binding: { kind: 'button', button: 'LEFT_THUMB' }, accent: 'neutral' },
      { id: 'back', x: 55.5, y: 10.5, widthPct: 10, heightPct: 11, cornerStyle: 'pill', tier: 'mini', scale: 1.0, visible: true, binding: { kind: 'button', button: 'BACK' }, accent: 'neutral' },
      { id: 'start', x: 67.5, y: 10.5, widthPct: 10, heightPct: 11, cornerStyle: 'pill', tier: 'mini', scale: 1.0, visible: true, binding: { kind: 'button', button: 'START' }, accent: 'neutral' },
      { id: 'pill_rb', x: 85.5, y: 10.5, widthPct: 22, heightPct: 11, cornerStyle: 'pill', tier: 'auxiliary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'RIGHT_SHOULDER' }, accent: 'neutral' },
      { id: 'aux_y', x: 55.5, y: 59.5, widthPct: 14, heightPct: 14, cornerStyle: 'tl_aux', tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'Y' }, accent: 'xbox' },
      { id: 'wing_b', x: 71.5, y: 59.5, widthPct: 14, heightPct: 14, cornerStyle: 'pill', tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'B' }, accent: 'xbox' },
      { id: 'trigger_rt', x: 88.5, y: 59.5, widthPct: 16, heightPct: 14, cornerStyle: 'tr_wing', tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'trigger', side: 'right' }, accent: 'player', dragCamera: true },
      { id: 'wing_x', x: 59.5, y: 82.5, widthPct: 22, heightPct: 26, cornerStyle: 'bl_wing', tier: 'secondary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'X' }, accent: 'xbox' },
      { id: 'primary_a', x: 84.5, y: 82.5, widthPct: 24, heightPct: 26, cornerStyle: 'br_primary', tier: 'primary', scale: 1.0, visible: true, binding: { kind: 'button', button: 'A' }, accent: 'xbox' },
    ],
  },
];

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

export function getEffectiveSlotLatchMode(slot: CustomButtonSlot): SlotLatchMode {
  if (slot.latchMode === 'toggle' || slot.latchMode === 'tap_lock' || slot.latchMode === 'none') {
    return slot.latchMode;
  }
  return slot.toggle ? 'toggle' : 'none';
}

export function cloneXboxTarget(target: XboxInputTarget): XboxInputTarget {
  if (target.kind === 'combo') {
    return {
      kind: 'combo',
      buttons: [...target.buttons],
      ...(target.triggers ? { triggers: [...target.triggers] } : {}),
    };
  }
  return { ...target };
}

export function cloneMobileProfile(profile: MobileHudProfile): MobileHudProfile {
  return {
    ...profile,
    cameraZone: { ...profile.cameraZone },
    leftStick: {
      ...profile.leftStick,
      ...(profile.leftStick.sprintTarget
        ? { sprintTarget: cloneXboxTarget(profile.leftStick.sprintTarget) }
        : {}),
    },
    swipeCamera: { ...profile.swipeCamera },
    slots: profile.slots.map((s) => ({
      ...s,
      binding: cloneXboxTarget(s.binding),
    })),
  };
}

export function getBuiltinMobileProfile(id: string): MobileHudProfile {
  const resolved = resolveBuiltinSchemeId(id) ?? id;
  const found =
    BUILTIN_MOBILE_PROFILES.find((p) => p.id === resolved) ?? BUILTIN_MOBILE_PROFILES[0];
  return cloneMobileProfile(found);
}

export function getEffectiveMobileProfile(
  profileId: string,
  customProfiles: Record<string, MobileHudProfile>,
): MobileHudProfile {
  const override = customProfiles[profileId];
  if (override) return cloneMobileProfile(override);
  const resolved = resolveBuiltinSchemeId(profileId);
  if (resolved && customProfiles[resolved]) {
    return cloneMobileProfile(customProfiles[resolved]);
  }
  return getBuiltinMobileProfile(resolved ?? profileId);
}

export function getSchemeDisplayName(
  schemeId: string,
  customProfiles: Record<string, MobileHudProfile>,
): string {
  const custom = customProfiles[schemeId];
  if (custom) return custom.name;
  const entry = BUILTIN_GAME_CATALOG.find((g) => g.id === schemeId);
  if (entry) return entry.name;
  const resolved = resolveBuiltinSchemeId(schemeId);
  if (resolved) {
    const fallback = BUILTIN_GAME_CATALOG.find((g) => g.id === resolved);
    if (fallback) return fallback.name;
  }
  return '横版派对';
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

function isValidCornerStyle(value: unknown): value is SlotCornerStyle {
  return (
    value === 'br_primary' ||
    value === 'bl_wing' ||
    value === 'tr_wing' ||
    value === 'tl_aux' ||
    value === 'pill' ||
    value === 'circle'
  );
}

function isValidLatchMode(value: unknown): value is SlotLatchMode {
  return value === 'none' || value === 'toggle' || value === 'tap_lock';
}

function isValidCameraMode(value: unknown): value is CameraControlMode {
  return value === 'off' || value === 'swipe' || value === 'right_stick';
}

function isValidSchemeMode(value: unknown): value is SchemeBaseMode {
  return value === 'party_zone' || value === 'action_zone' || value === 'classic_xbox';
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

export function sanitizeCameraZoneConfig(
  raw: unknown,
  fallback: CameraZoneConfig = DEFAULT_CAMERA_ZONE_CONFIG,
): CameraZoneConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...fallback };
  const obj = raw as Record<string, unknown>;
  const leftPct = round1(clampNum(obj.leftPct as number, 35, 80, fallback.leftPct));
  const topPct = round1(clampNum(obj.topPct as number, 2, 60, fallback.topPct));
  const widthPct = round1(clampNum(obj.widthPct as number, 18, 62, fallback.widthPct));
  const heightPct = round1(clampNum(obj.heightPct as number, 18, 86, fallback.heightPct));
  return {
    leftPct,
    topPct,
    widthPct: Math.min(widthPct, round1(99 - leftPct)),
    heightPct: Math.min(heightPct, round1(98 - topPct)),
    rightStickMode:
      obj.rightStickMode === 'fixed' || obj.rightStickMode === 'floating'
        ? obj.rightStickMode
        : fallback.rightStickMode,
  };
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
  const sprintTarget = sanitizeXboxInputTarget(obj.sprintTarget);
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
    ...(sprintTarget ? { sprintTarget } : {}),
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

  const base = fallback ?? getBuiltinMobileProfile('builtin:party_general');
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
    const widthPct =
      typeof s.widthPct === 'number' && Number.isFinite(s.widthPct)
        ? round1(clampNum(s.widthPct, 6, 48, 16))
        : undefined;
    const heightPct =
      typeof s.heightPct === 'number' && Number.isFinite(s.heightPct)
        ? round1(clampNum(s.heightPct, 6, 60, 14))
        : undefined;
    const latchMode: SlotLatchMode | undefined = isValidLatchMode(s.latchMode)
      ? s.latchMode
      : s.toggle === true
        ? 'toggle'
        : undefined;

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
      ...(latchMode ? { latchMode } : {}),
      ...(typeof s.dragCamera === 'boolean' ? { dragCamera: s.dragCamera } : {}),
      ...(widthPct !== undefined && heightPct !== undefined ? { widthPct, heightPct } : {}),
      ...(isValidCornerStyle(s.cornerStyle) ? { cornerStyle: s.cornerStyle } : {}),
      ...(typeof s.stowed === 'boolean' ? { stowed: s.stowed } : {}),
    });
  }

  if (slots.length === 0) return null;

  const swipeCamera = sanitizeSwipeCameraConfig(obj.swipeCamera, base.swipeCamera);
  const cameraMode: CameraControlMode = isValidCameraMode(obj.cameraMode)
    ? obj.cameraMode
    : swipeCamera.enabled
      ? 'swipe'
      : 'off';
  const mode: SchemeBaseMode = isValidSchemeMode(obj.mode)
    ? obj.mode
    : cameraMode === 'off'
      ? 'party_zone'
      : 'action_zone';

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
    mode,
    cameraMode,
    cameraZone: sanitizeCameraZoneConfig(obj.cameraZone, base.cameraZone),
    labelMode: isValidLabelMode(obj.labelMode) ? obj.labelMode : base.labelMode,
    leftStick: sanitizeLeftStickConfig(obj.leftStick, base.leftStick),
    swipeCamera,
    slots,
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now(),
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

export function tierCircleDiameter(tier: SlotVisualTier): number {
  switch (tier) {
    case 'primary':
      return 82;
    case 'secondary':
      return 58;
    case 'auxiliary':
      return 48;
    case 'mini':
      return 38;
  }
}

export function computeSlotHitRect(
  slot: CustomButtonSlot,
  vpWidth: number,
  vpHeight: number,
  globalButtonScale = 1,
): SlotHitRect {
  const cx = (slot.x / 100) * vpWidth;
  const cy = (slot.y / 100) * vpHeight;
  const isZone = slot.widthPct !== undefined && slot.heightPct !== undefined;

  if (isZone) {
    // Tiled blind zones cap global scale expansion at 1.02 so gutters never collapse.
    const zoneScale = Math.min(globalButtonScale, 1.02) * slot.scale;
    const w = (slot.widthPct! / 100) * vpWidth * zoneScale;
    const h = (slot.heightPct! / 100) * vpHeight * zoneScale;
    return {
      id: slot.id,
      left: cx - w / 2,
      top: cy - h / 2,
      right: cx + w / 2,
      bottom: cy + h / 2,
      isCircle: false,
      cx,
      cy,
      r: Math.min(w, h) / 2,
    };
  }

  const vpScale = vpHeight <= 360 ? 0.86 : 1;
  const hitPad = slot.tier === 'mini' ? 6 : 7;
  const diameter = tierCircleDiameter(slot.tier) * slot.scale * globalButtonScale * vpScale + hitPad * 2;
  const r = diameter / 2;
  return {
    id: slot.id,
    left: cx - r,
    top: cy - r,
    right: cx + r,
    bottom: cy + r,
    isCircle: true,
    cx,
    cy,
    r,
  };
}

export function detectLayoutOverlaps(
  slots: readonly CustomButtonSlot[],
  vpWidth: number,
  vpHeight: number,
  globalButtonScale = 1,
): Array<[string, string]> {
  const active = slots
    .filter((s) => s.visible && !s.stowed)
    .map((s) => computeSlotHitRect(s, vpWidth, vpHeight, globalButtonScale));

  const overlaps: Array<[string, string]> = [];
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      if (a.isCircle && b.isCircle) {
        const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
        if (dist < a.r + b.r - 2) {
          overlaps.push([a.id, b.id]);
        }
      } else {
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 2 && overlapY > 2) {
          overlaps.push([a.id, b.id]);
        }
      }
    }
  }
  return overlaps;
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
  const minX = Math.max(48, zoneWidthPct + 6);
  const candidates: Array<{ x: number; y: number }> = [
    { x: 54, y: 26 },
    { x: 70, y: 26 },
    { x: 86, y: 26 },
    { x: 56, y: 42 },
    { x: 74, y: 42 },
    { x: 88, y: 42 },
    { x: 54, y: 66 },
    { x: 64, y: 84 },
  ];
  let best = { x: Math.max(minX, 60), y: 28 };
  let bestMinDist = -1;

  for (const c of candidates) {
    const cx = Math.max(minX, Math.min(92, c.x));
    const minDist = existingSlots.reduce((acc, s) => {
      if (!s.visible || s.stowed) return acc;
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

export function createBlankMobileProfile(name = '我的自定义方案'): MobileHudProfile {
  return {
    id: `user:${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: Array.from(name.trim() || '自定义方案').slice(0, 20).join(''),
    description: '从极简盲操热区创建的个性化方案',
    isBuiltin: false,
    mode: 'party_zone',
    cameraMode: 'off',
    cameraZone: { ...DEFAULT_CAMERA_ZONE_CONFIG },
    labelMode: 'xbox_only',
    leftStick: { ...DEFAULT_LEFT_STICK_CONFIG },
    swipeCamera: { ...DEFAULT_SWIPE_CAMERA_CONFIG, enabled: false },
    updatedAt: Date.now(),
    slots: [
      {
        id: 'primary_a',
        x: 84,
        y: 77,
        widthPct: 26,
        heightPct: 36,
        cornerStyle: 'br_primary',
        tier: 'primary',
        scale: 1.0,
        visible: true,
        binding: { kind: 'button', button: 'A' },
        label: '主键',
        accent: 'xbox',
      },
      {
        id: 'back',
        x: 42,
        y: 10,
        widthPct: 11,
        heightPct: 11,
        cornerStyle: 'pill',
        tier: 'mini',
        scale: 1.0,
        visible: true,
        binding: { kind: 'button', button: 'BACK' },
        label: '视角',
        accent: 'neutral',
      },
      {
        id: 'start',
        x: 55.5,
        y: 10,
        widthPct: 11,
        heightPct: 11,
        cornerStyle: 'pill',
        tier: 'mini',
        scale: 1.0,
        visible: true,
        binding: { kind: 'button', button: 'START' },
        label: '菜单',
        accent: 'neutral',
      },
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
