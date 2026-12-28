export type SchemeBaseMode = 'party_zone' | 'action_zone' | 'classic_xbox';

export interface BuiltinGameCatalogEntry {
  readonly id: string;
  readonly shortCode: string;
  readonly name: string;
  readonly subtitle: string;
  readonly category: 'game' | 'mode';
  readonly mode: SchemeBaseMode;
  readonly badge: string;
}

export const BUILTIN_GAME_CATALOG: readonly BuiltinGameCatalogEntry[] = [
  {
    id: 'builtin:party_general',
    shortCode: 'party',
    name: '横版派对',
    subtitle: '大面积 ABXY 盲操热区 + 顶部肩键，关闭右摇杆防误触',
    category: 'mode',
    mode: 'party_zone',
    badge: '默认推荐',
  },
  {
    id: 'builtin:action_general',
    shortCode: 'action',
    name: '3D 射击动作',
    subtitle: '独立视角区/右摇杆 + 按住 RT/LT 同步拖准星 + LB/RB/L3 全露出',
    category: 'mode',
    mode: 'action_zone',
    badge: '视角+肩键',
  },
  {
    id: 'builtin:classic_xbox',
    shortCode: 'classic',
    name: '经典完整手柄',
    subtitle: '传统双摇杆 + 八向十字键 + ABXY + 肩键扳机',
    category: 'mode',
    mode: 'classic_xbox',
    badge: '双摇杆全键',
  },
] as const;

const LEGACY_ID_MAP: Record<string, string> = {
  'builtin:mobile_party': 'builtin:party_general',
  'builtin:game_overcooked': 'builtin:party_general',
  'builtin:game_moving_out': 'builtin:party_general',
  'builtin:mobile_coop3d': 'builtin:action_general',
  'builtin:mobile_physics': 'builtin:action_general',
  'builtin:mobile_arpg': 'builtin:action_general',
  'builtin:game_it_takes_two': 'builtin:action_general',
  'builtin:game_human_fall_flat': 'builtin:action_general',
  'builtin:game_party_animals': 'builtin:action_general',
};

export function resolveBuiltinSchemeId(input: string | null | undefined): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const legacy = LEGACY_ID_MAP[lower] ?? LEGACY_ID_MAP[trimmed];
  if (legacy) return legacy;

  const found = BUILTIN_GAME_CATALOG.find(
    (entry) => entry.id.toLowerCase() === lower || entry.shortCode.toLowerCase() === lower,
  );
  return found ? found.id : null;
}

export function getGameCatalogEntry(
  idOrCode: string | null | undefined,
): BuiltinGameCatalogEntry | undefined {
  const resolved = resolveBuiltinSchemeId(idOrCode);
  if (!resolved) return undefined;
  return BUILTIN_GAME_CATALOG.find((entry) => entry.id === resolved);
}
