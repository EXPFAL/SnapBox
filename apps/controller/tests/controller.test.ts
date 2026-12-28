import { describe, expect, it } from 'vitest';
import { ButtonMask } from '@snapbox/protocol';
import {
  ALL_CONTROL_IDS,
  SETTINGS_STORAGE_KEY,
  clampPlacement,
  createDefaultSettings,
  getDefaultLayout,
  getEffectiveLayout,
  loadControllerSettings,
  resetPresetLayout,
  saveControllerSettings,
  updateControlPlacement,
} from '../src/layouts.js';
import {
  TouchInputAggregator,
  applyStickCurve,
  resolveDpad8Way,
} from '../src/touchEngine.js';

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

describe('applyStickCurve', () => {
  it('zeros inputs inside the radial deadzone', () => {
    expect(applyStickCurve(0.05, 0.05, 0.1, 1)).toEqual({ x: 0, y: 0 });
    expect(applyStickCurve(0.1, 0, 0.1, 1)).toEqual({ x: 0, y: 0 });
  });

  it('rescales beyond deadzone and preserves direction angle', () => {
    const out = applyStickCurve(0.55, 0, 0.1, 1);
    expect(out.x).toBeCloseTo(0.5, 4);
    expect(out.y).toBeCloseTo(0, 4);

    const diag = applyStickCurve(0.6, 0.6, 0.1, 1);
    expect(diag.x).toBeCloseTo(diag.y, 5);
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(
      (Math.hypot(0.6, 0.6) - 0.1) / 0.9,
      4,
    );
  });

  it('clamps magnitude to 1 and respects sensitivity curve', () => {
    const clamped = applyStickCurve(2, 0, 0.15, 1);
    expect(clamped.x).toBeCloseTo(1, 5);
    expect(clamped.y).toBeCloseTo(0, 5);

    const linear = applyStickCurve(0.55, 0, 0.1, 1.0);
    const higherSens = applyStickCurve(0.55, 0, 0.1, 1.5);
    const lowerSens = applyStickCurve(0.55, 0, 0.1, 0.7);
    expect(higherSens.x).toBeGreaterThan(linear.x);
    expect(lowerSens.x).toBeLessThan(linear.x);
  });
});

describe('resolveDpad8Way', () => {
  it('returns 0 inside center dead radius', () => {
    expect(resolveDpad8Way(0, 0, 14)).toBe(0);
    expect(resolveDpad8Way(6, 6, 14)).toBe(0);
  });

  it('resolves all 8 cardinal and diagonal directions', () => {
    expect(resolveDpad8Way(30, 0, 10)).toBe(ButtonMask.DPAD_RIGHT);
    expect(resolveDpad8Way(30, -30, 10)).toBe(ButtonMask.DPAD_UP | ButtonMask.DPAD_RIGHT);
    expect(resolveDpad8Way(0, -30, 10)).toBe(ButtonMask.DPAD_UP);
    expect(resolveDpad8Way(-30, -30, 10)).toBe(ButtonMask.DPAD_UP | ButtonMask.DPAD_LEFT);
    expect(resolveDpad8Way(-30, 0, 10)).toBe(ButtonMask.DPAD_LEFT);
    expect(resolveDpad8Way(-30, 30, 10)).toBe(ButtonMask.DPAD_DOWN | ButtonMask.DPAD_LEFT);
    expect(resolveDpad8Way(0, 30, 10)).toBe(ButtonMask.DPAD_DOWN);
    expect(resolveDpad8Way(30, 30, 10)).toBe(ButtonMask.DPAD_DOWN | ButtonMask.DPAD_RIGHT);
  });
});

describe('TouchInputAggregator', () => {
  it('tracks simultaneous multi-touch pointers independently without cross-talk', () => {
    const agg = new TouchInputAggregator();
    expect(agg.setStick(1, 'left', 0.5, 1)).toBe(true);
    // Second finger cannot hijack owned stick
    expect(agg.setStick(2, 'left', -1, 0)).toBe(false);
    agg.setDpad(2, ButtonMask.DPAD_UP | ButtonMask.DPAD_RIGHT);
    agg.setButton(3, ButtonMask.A);
    agg.setButton(4, ButtonMask.B);
    agg.setTrigger(5, 'right', 1);

    const s1 = agg.getState();
    expect(s1.buttons).toBe(
      ButtonMask.DPAD_UP | ButtonMask.DPAD_RIGHT | ButtonMask.A | ButtonMask.B,
    );
    expect(s1.rt).toBe(255);
    expect(s1.ly).toBe(32767);
    expect(s1.lx).toBeGreaterThan(0);

    // Releasing finger 3 leaves all other controls intact
    agg.releasePointer(3);
    const s2 = agg.getState();
    expect(s2.buttons).toBe(ButtonMask.DPAD_UP | ButtonMask.DPAD_RIGHT | ButtonMask.B);
    expect(s2.rt).toBe(255);
    expect(s2.ly).toBe(32767);

    // Reset all returns neutral state
    const neutral = agg.resetAll();
    expect(neutral).toEqual({ buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 });
    expect(agg.hasStickOwner('left')).toBe(false);
  });
});

describe('layouts and settings persistence', () => {
  it('provides all 13 controls for each preset with expected defaults', () => {
    for (const preset of ['standard', 'party', 'fighting'] as const) {
      const layout = getDefaultLayout(preset);
      for (const id of ALL_CONTROL_IDS) {
        expect(layout[id]).toBeDefined();
      }
    }
    expect(getDefaultLayout('party').right_stick.visible).toBe(false);
    expect(getDefaultLayout('party').left_stick.scale).toBeGreaterThan(1.2);
    expect(getDefaultLayout('fighting').dpad.visible).toBe(true);
    expect(getDefaultLayout('fighting').left_stick.visible).toBe(false);
  });

  it('isolates custom edits per preset and clamps bounds', () => {
    const base = createDefaultSettings();
    const clamped = clampPlacement({ x: 200, y: -10, scale: 5, visible: true });
    expect(clamped).toEqual({ x: 95, y: 5, scale: 1.6, visible: true });

    const edited = updateControlPlacement(base, 'party', 'abxy', { x: 82, scale: 1.4 });
    expect(getEffectiveLayout(edited, 'party').abxy.x).toBe(82);
    expect(getEffectiveLayout(edited, 'standard').abxy.x).toBe(
      getDefaultLayout('standard').abxy.x,
    );

    const reset = resetPresetLayout(edited, 'party');
    expect(getEffectiveLayout(reset, 'party')).toEqual(getDefaultLayout('party'));
  });

  it('round-trips settings via storage and recovers from corrupt JSON', () => {
    const store = createMemoryStorage();
    const custom = updateControlPlacement(
      {
        ...createDefaultSettings(),
        activePreset: 'fighting',
        stickMode: 'floating',
        deadzone: 0.18,
        sensitivity: 1.25,
        globalOpacity: 0.75,
        hapticsEnabled: false,
      },
      'fighting',
      'dpad',
      { x: 24, y: 62, scale: 1.45 },
    );

    saveControllerSettings(custom, store);
    const loaded = loadControllerSettings(store);
    expect(loaded.activePreset).toBe('fighting');
    expect(loaded.stickMode).toBe('floating');
    expect(loaded.deadzone).toBe(0.18);
    expect(loaded.sensitivity).toBe(1.25);
    expect(loaded.globalOpacity).toBe(0.75);
    expect(loaded.hapticsEnabled).toBe(false);
    expect(getEffectiveLayout(loaded, 'fighting').dpad.x).toBe(24);

    store.setItem(SETTINGS_STORAGE_KEY, '{corrupt json');
    expect(loadControllerSettings(store)).toEqual(createDefaultSettings());
  });
});
