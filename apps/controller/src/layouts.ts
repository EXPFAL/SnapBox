import type { ButtonHapticsMode } from './haptics.js';
import {
  sanitizeMobileProfile,
  type LayoutEngineKind,
  type MobileHudProfile,
} from './mobileLayouts.js';

export type LayoutPresetId = 'standard' | 'party' | 'fighting';

export type StickMode = 'fixed' | 'floating';

export type ControlId =
  | 'left_stick'
  | 'right_stick'
  | 'dpad'
  | 'abxy'
  | 'lt'
  | 'lb'
  | 'rb'
  | 'rt'
  | 'back'
  | 'guide'
  | 'start'
  | 'l3'
  | 'r3';

export interface ControlPlacement {
  x: number;
  y: number;
  scale: number;
  visible: boolean;
}

export type PresetLayoutConfig = Record<ControlId, ControlPlacement>;

export interface ControllerSettings {
  schemaVersion: 2;
  activeEngine: LayoutEngineKind;
  activePreset: LayoutPresetId;
  activeMobileProfileId: string;
  stickMode: StickMode;
  floatingFollow: boolean;
  stickTravel: number;
  deadzone: number;
  sensitivity: number;
  globalOpacity: number;
  hapticsEnabled: boolean;
  buttonHaptics: ButtonHapticsMode;
  visualRumbleEnabled: boolean;
  customLayouts: Partial<Record<LayoutPresetId, PresetLayoutConfig>>;
  mobileProfiles: Record<string, MobileHudProfile>;
}

export const SETTINGS_STORAGE_KEY = 'snapbox_controller_settings_v1';

export const ALL_CONTROL_IDS: readonly ControlId[] = [
  'left_stick',
  'right_stick',
  'dpad',
  'abxy',
  'lt',
  'lb',
  'rb',
  'rt',
  'back',
  'guide',
  'start',
  'l3',
  'r3',
] as const;

export const CONTROL_LABELS: Record<ControlId, string> = {
  left_stick: '左摇杆 LS',
  right_stick: '右摇杆 RS',
  dpad: '十字键 D-Pad',
  abxy: 'ABXY 按键组',
  lt: '左扳机 LT',
  lb: '左肩键 LB',
  rb: '右肩键 RB',
  rt: '右扳机 RT',
  back: 'View 键',
  guide: 'Xbox 键',
  start: 'Menu 键',
  l3: '左摇杆按下 L3',
  r3: '右摇杆按下 R3',
};

export interface PresetMeta {
  readonly id: LayoutPresetId;
  readonly name: string;
  readonly description: string;
}

export const PRESET_META: readonly PresetMeta[] = [
  {
    id: 'standard',
    name: '标准 Xbox',
    description: '完整双摇杆 + 十字键 + ABXY + 肩键与扳机',
  },
  {
    id: 'party',
    name: '派对简易',
    description: '超大摇杆与 ABXY，适合《胡闹厨房》《双人成行》等',
  },
  {
    id: 'fighting',
    name: '动作 / 格斗',
    description: '大号八向滑动十字键与 ABXY，适合横版过关与格斗',
  },
] as const;

const DEFAULT_LAYOUTS: Record<LayoutPresetId, PresetLayoutConfig> = {
  standard: {
    lt: { x: 11, y: 12, scale: 1.0, visible: true },
    lb: { x: 25, y: 12, scale: 1.0, visible: true },
    rb: { x: 75, y: 12, scale: 1.0, visible: true },
    rt: { x: 89, y: 12, scale: 1.0, visible: true },
    left_stick: { x: 15, y: 50, scale: 1.0, visible: true },
    dpad: { x: 32, y: 74, scale: 0.95, visible: true },
    abxy: { x: 83, y: 50, scale: 1.0, visible: true },
    right_stick: { x: 66, y: 74, scale: 0.95, visible: true },
    back: { x: 43, y: 38, scale: 0.95, visible: true },
    guide: { x: 50, y: 24, scale: 0.95, visible: true },
    start: { x: 57, y: 38, scale: 0.95, visible: true },
    l3: { x: 15, y: 84, scale: 0.9, visible: true },
    r3: { x: 83, y: 84, scale: 0.9, visible: true },
  },
  party: {
    lt: { x: 12, y: 13, scale: 1.15, visible: true },
    lb: { x: 28, y: 13, scale: 1.15, visible: true },
    rb: { x: 72, y: 13, scale: 1.15, visible: true },
    rt: { x: 88, y: 13, scale: 1.15, visible: true },
    left_stick: { x: 21, y: 60, scale: 1.3, visible: true },
    abxy: { x: 79, y: 58, scale: 1.3, visible: true },
    back: { x: 43, y: 26, scale: 0.95, visible: true },
    start: { x: 57, y: 26, scale: 0.95, visible: true },
    dpad: { x: 36, y: 78, scale: 0.9, visible: false },
    right_stick: { x: 64, y: 78, scale: 0.9, visible: false },
    guide: { x: 50, y: 24, scale: 0.9, visible: false },
    l3: { x: 12, y: 88, scale: 0.85, visible: false },
    r3: { x: 88, y: 88, scale: 0.85, visible: false },
  },
  fighting: {
    lt: { x: 12, y: 13, scale: 1.15, visible: true },
    lb: { x: 28, y: 13, scale: 1.15, visible: true },
    rb: { x: 72, y: 13, scale: 1.15, visible: true },
    rt: { x: 88, y: 13, scale: 1.15, visible: true },
    dpad: { x: 21, y: 60, scale: 1.35, visible: true },
    abxy: { x: 79, y: 58, scale: 1.25, visible: true },
    back: { x: 43, y: 26, scale: 0.95, visible: true },
    start: { x: 57, y: 26, scale: 0.95, visible: true },
    left_stick: { x: 34, y: 78, scale: 0.9, visible: false },
    right_stick: { x: 66, y: 78, scale: 0.9, visible: false },
    guide: { x: 50, y: 24, scale: 0.9, visible: false },
    l3: { x: 12, y: 88, scale: 0.85, visible: false },
    r3: { x: 88, y: 88, scale: 0.85, visible: false },
  },
};

export function createDefaultSettings(): ControllerSettings {
  return {
    schemaVersion: 2,
    activeEngine: 'mobile_hud',
    activePreset: 'standard',
    activeMobileProfileId: 'builtin:mobile_party',
    stickMode: 'fixed',
    floatingFollow: false,
    stickTravel: 54,
    deadzone: 0.1,
    sensitivity: 1.0,
    globalOpacity: 0.9,
    hapticsEnabled: true,
    buttonHaptics: 'light',
    visualRumbleEnabled: true,
    customLayouts: {},
    mobileProfiles: {},
  };
}

function cloneLayout(layout: PresetLayoutConfig): PresetLayoutConfig {
  const out = {} as PresetLayoutConfig;
  for (const id of ALL_CONTROL_IDS) {
    out[id] = { ...layout[id] };
  }
  return out;
}

export function getDefaultLayout(preset: LayoutPresetId): PresetLayoutConfig {
  return cloneLayout(DEFAULT_LAYOUTS[preset]);
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

export function clampPlacement(p: ControlPlacement): ControlPlacement {
  return {
    x: Math.round(clamp(p.x, 5, 95) * 10) / 10,
    y: Math.round(clamp(p.y, 5, 95) * 10) / 10,
    scale: Math.round(clamp(p.scale, 0.65, 1.6) * 100) / 100,
    visible: Boolean(p.visible),
  };
}

export function getEffectiveLayout(
  settings: ControllerSettings,
  preset: LayoutPresetId = settings.activePreset,
): PresetLayoutConfig {
  const custom = settings.customLayouts[preset];
  if (!custom) {
    return getDefaultLayout(preset);
  }
  const base = getDefaultLayout(preset);
  for (const id of ALL_CONTROL_IDS) {
    if (custom[id]) {
      base[id] = clampPlacement(custom[id]);
    }
  }
  return base;
}

export function updateControlPlacement(
  settings: ControllerSettings,
  preset: LayoutPresetId,
  controlId: ControlId,
  patch: Partial<ControlPlacement>,
): ControllerSettings {
  const current = getEffectiveLayout(settings, preset);
  current[controlId] = clampPlacement({ ...current[controlId], ...patch });
  return {
    ...settings,
    customLayouts: {
      ...settings.customLayouts,
      [preset]: current,
    },
  };
}

export function resetPresetLayout(
  settings: ControllerSettings,
  preset: LayoutPresetId,
): ControllerSettings {
  const nextCustom = { ...settings.customLayouts };
  delete nextCustom[preset];
  return {
    ...settings,
    customLayouts: nextCustom,
  };
}

function isPresetId(value: unknown): value is LayoutPresetId {
  return value === 'standard' || value === 'party' || value === 'fighting';
}

function isStickMode(value: unknown): value is StickMode {
  return value === 'fixed' || value === 'floating';
}

function isButtonHapticsMode(value: unknown): value is ButtonHapticsMode {
  return value === 'off' || value === 'light' || value === 'medium';
}

function isEngineKind(value: unknown): value is LayoutEngineKind {
  return value === 'classic' || value === 'mobile_hud';
}

function parseCustomLayout(raw: unknown, fallback: PresetLayoutConfig): PresetLayoutConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const obj = raw as Record<string, unknown>;
  const out = cloneLayout(fallback);
  for (const id of ALL_CONTROL_IDS) {
    const entry = obj[id];
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const e = entry as Record<string, unknown>;
      out[id] = clampPlacement({
        x: typeof e.x === 'number' ? e.x : fallback[id].x,
        y: typeof e.y === 'number' ? e.y : fallback[id].y,
        scale: typeof e.scale === 'number' ? e.scale : fallback[id].scale,
        visible: typeof e.visible === 'boolean' ? e.visible : fallback[id].visible,
      });
    }
  }
  return out;
}

export function loadControllerSettings(storage?: Storage): ControllerSettings {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  const defaults = createDefaultSettings();
  if (!store) return defaults;

  try {
    const raw = store.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaults;
    }
    const obj = parsed as Record<string, unknown>;
    const isLegacyV1 = obj.schemaVersion !== 2;

    const customLayouts: Partial<Record<LayoutPresetId, PresetLayoutConfig>> = {};
    if (obj.customLayouts && typeof obj.customLayouts === 'object' && !Array.isArray(obj.customLayouts)) {
      const cl = obj.customLayouts as Record<string, unknown>;
      for (const preset of ['standard', 'party', 'fighting'] as const) {
        const parsedLayout = parseCustomLayout(cl[preset], DEFAULT_LAYOUTS[preset]);
        if (parsedLayout) {
          customLayouts[preset] = parsedLayout;
        }
      }
    }

    const mobileProfiles: Record<string, MobileHudProfile> = {};
    if (obj.mobileProfiles && typeof obj.mobileProfiles === 'object' && !Array.isArray(obj.mobileProfiles)) {
      for (const [id, entry] of Object.entries(obj.mobileProfiles as Record<string, unknown>)) {
        const sanitized = sanitizeMobileProfile(entry);
        if (sanitized) {
          mobileProfiles[id] = sanitized;
        }
      }
    }

    return {
      schemaVersion: 2,
      // Legacy v1 users stay on classic engine automatically so their UI never shifts unexpectedly.
      activeEngine: isLegacyV1
        ? 'classic'
        : isEngineKind(obj.activeEngine)
          ? obj.activeEngine
          : defaults.activeEngine,
      activePreset: isPresetId(obj.activePreset) ? obj.activePreset : defaults.activePreset,
      activeMobileProfileId:
        typeof obj.activeMobileProfileId === 'string' && obj.activeMobileProfileId.trim()
          ? obj.activeMobileProfileId.trim()
          : defaults.activeMobileProfileId,
      stickMode: isStickMode(obj.stickMode) ? obj.stickMode : defaults.stickMode,
      floatingFollow:
        typeof obj.floatingFollow === 'boolean' ? obj.floatingFollow : defaults.floatingFollow,
      stickTravel:
        typeof obj.stickTravel === 'number'
          ? Math.round(clamp(obj.stickTravel, 38, 72))
          : defaults.stickTravel,
      deadzone:
        typeof obj.deadzone === 'number' ? clamp(obj.deadzone, 0, 0.35) : defaults.deadzone,
      sensitivity:
        typeof obj.sensitivity === 'number'
          ? clamp(obj.sensitivity, 0.6, 1.6)
          : defaults.sensitivity,
      globalOpacity:
        typeof obj.globalOpacity === 'number'
          ? clamp(obj.globalOpacity, 0.35, 1.0)
          : defaults.globalOpacity,
      hapticsEnabled:
        typeof obj.hapticsEnabled === 'boolean' ? obj.hapticsEnabled : defaults.hapticsEnabled,
      buttonHaptics: isButtonHapticsMode(obj.buttonHaptics)
        ? obj.buttonHaptics
        : defaults.buttonHaptics,
      visualRumbleEnabled:
        typeof obj.visualRumbleEnabled === 'boolean'
          ? obj.visualRumbleEnabled
          : defaults.visualRumbleEnabled,
      customLayouts,
      mobileProfiles,
    };
  } catch {
    return defaults;
  }
}

export function saveControllerSettings(settings: ControllerSettings, storage?: Storage): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
