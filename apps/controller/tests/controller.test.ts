import { describe, expect, it } from 'vitest';
import { ButtonMask } from '@snapbox/protocol';
import {
  ALL_CONTROL_IDS,
  BUTTON_SIZE_SCALE,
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
import { HapticsController } from '../src/haptics.js';
import {
  BUILTIN_MOBILE_PROFILE_IDS,
  BUILTIN_MOBILE_PROFILES,
  decodeSharePayload,
  detectLayoutOverlaps,
  encodeSharePayload,
  exportProfileToJson,
  getBuiltinMobileProfile,
  importProfileFromJson,
  sanitizeMobileProfile,
} from '../src/mobileLayouts.js';
import {
  TouchInputAggregator,
  applyStickCurve,
  computeStickStep,
  resolveDpad8Way,
} from '../src/touchEngine.js';
import {
  decideSliderGesture,
  snapSliderValue,
} from '../src/components/TouchSafeSlider.js';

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
  it('provides all 13 controls for each classic preset with expected defaults', () => {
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
        activeSchemeId: 'builtin:action_general',
        activePreset: 'fighting',
        buttonSizePreset: 'large',
        cameraSpeedPreset: 'fast',
        hapticsLevel: 'strong',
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
    expect(loaded.schemaVersion).toBe(3);
    expect(loaded.activeSchemeId).toBe('builtin:action_general');
    expect(loaded.buttonSizePreset).toBe('large');
    expect(loaded.cameraSpeedPreset).toBe('fast');
    expect(loaded.hapticsLevel).toBe('strong');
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

  it('migrates legacy v1 and v2 saved settings to schemaVersion 3', () => {
    const store = createMemoryStorage();
    store.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        activePreset: 'party',
        stickMode: 'floating',
        deadzone: 0.12,
        sensitivity: 1.1,
        globalOpacity: 0.8,
        hapticsEnabled: true,
        visualRumbleEnabled: true,
        customLayouts: {},
      }),
    );
    const loadedV1 = loadControllerSettings(store);
    expect(loadedV1.schemaVersion).toBe(3);
    expect(loadedV1.activeSchemeId).toBe('builtin:classic_xbox');
    expect(loadedV1.activeEngine).toBe('classic');
    expect(loadedV1.activePreset).toBe('party');

    store.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 2,
        activeEngine: 'mobile_hud',
        activeMobileProfileId: 'builtin:mobile_physics',
        mobileProfiles: {},
      }),
    );
    const loadedV2 = loadControllerSettings(store);
    expect(loadedV2.schemaVersion).toBe(3);
    expect(loadedV2.activeSchemeId).toBe('builtin:action_general');
    expect(loadedV2.activeEngine).toBe('mobile_hud');

    store.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 3,
        activeSchemeId: 'builtin:game_overcooked',
        mobileProfiles: {},
      }),
    );
    const loadedLegacyGame = loadControllerSettings(store);
    expect(loadedLegacyGame.activeSchemeId).toBe('builtin:party_general');
  });
});

describe('TouchInputAggregator mobile extensions', () => {
  it('supports Toggle latch layer, explicit setSlotLatch, getLatchedEntries, and resetAll', () => {
    const agg = new TouchInputAggregator();
    expect(agg.toggleSlotLatch('grab_l', { kind: 'trigger', side: 'left' })).toBe(true);
    expect(agg.isSlotLatched('grab_l')).toBe(true);
    expect(agg.getState().lt).toBe(255);

    agg.setSlotLatch('grab_r', { kind: 'trigger', side: 'right' });
    expect(agg.getLatchedEntries()).toHaveLength(2);
    expect(agg.getState().rt).toBe(255);

    // Releasing live pointers leaves latch intact
    agg.releasePointer(1);
    expect(agg.getState().lt).toBe(255);

    // Clear single latch via setSlotLatch(id, null)
    agg.setSlotLatch('grab_l', null);
    expect(agg.getState().lt).toBe(0);
    expect(agg.getState().rt).toBe(255);

    // Toggle off
    expect(agg.toggleSlotLatch('grab_r', { kind: 'trigger', side: 'right' })).toBe(false);
    expect(agg.getState().rt).toBe(0);

    // Re-latch and force resetAll (e.g. backgrounding / modal opened)
    agg.toggleSlotLatch('grab_r', { kind: 'trigger', side: 'right' });
    agg.setRimSprint(true, { kind: 'button', button: 'B' });
    expect(agg.getState().rt).toBe(255);
    expect(agg.getState().buttons & ButtonMask.B).toBeTruthy();

    const neutral = agg.resetAll();
    expect(neutral.rt).toBe(0);
    expect(neutral.buttons).toBe(0);
    expect(agg.isSlotLatched('grab_r')).toBe(false);
  });

  it('supports custom rim sprint target (default L3 or custom RT/button)', () => {
    const agg = new TouchInputAggregator();
    agg.setRimSprint(true);
    expect(agg.getState().buttons & ButtonMask.LEFT_THUMB).toBeTruthy();
    agg.setRimSprint(false);
    expect(agg.getState().buttons).toBe(0);

    agg.setRimSprint(true, { kind: 'trigger', side: 'right' });
    expect(agg.getState().rt).toBe(255);
    agg.setRimSprint(false);
    expect(agg.getState().rt).toBe(0);
  });

  it('supports combo multi-button + dual triggers and atomic dragCamera release', () => {
    const agg = new TouchInputAggregator();
    agg.setBinding(10, {
      kind: 'combo',
      buttons: ['A', 'X'],
      triggers: ['left', 'right'],
    });
    agg.setStick(10, 'right', 0.5, -0.5);
    agg.setStick(11, 'left', -1, 0);
    agg.setButton(12, ButtonMask.B);

    const s1 = agg.getState();
    expect(s1.buttons).toBe(ButtonMask.A | ButtonMask.X | ButtonMask.B);
    expect(s1.lt).toBe(255);
    expect(s1.rt).toBe(255);
    expect(s1.rx).toBeGreaterThan(0);
    expect(s1.ry).toBeLessThan(0);
    expect(s1.lx).toBe(-32768);

    agg.releasePointer(10);
    const s2 = agg.getState();
    expect(s2.buttons).toBe(ButtonMask.B);
    expect(s2.lt).toBe(0);
    expect(s2.rt).toBe(0);
    expect(s2.rx).toBe(0);
    expect(s2.ry).toBe(0);
    expect(s2.lx).toBe(-32768);
  });
});

describe('mobileLayouts, blind zones, and overlap detection', () => {
  it('exposes the 2 streamlined generic touch profiles with all shoulders visible and pure Xbox labels', () => {
    expect(BUILTIN_MOBILE_PROFILES.map((p) => p.id)).toEqual([...BUILTIN_MOBILE_PROFILE_IDS]);
    const party = getBuiltinMobileProfile('builtin:party_general');
    const action = getBuiltinMobileProfile('builtin:action_general');

    expect(party.cameraMode).toBe('off');
    expect(party.labelMode).toBe('xbox_only');
    expect(party.slots.every((s) => !s.stowed)).toBe(true);
    expect(party.slots.some((s) => s.binding.kind === 'button' && s.binding.button === 'LEFT_SHOULDER')).toBe(true);
    expect(party.slots.some((s) => s.binding.kind === 'button' && s.binding.button === 'RIGHT_SHOULDER')).toBe(true);

    expect(action.cameraMode).toBe('swipe');
    expect(action.labelMode).toBe('xbox_only');
    expect(action.leftStick.outerRimSprintL3).toBe(false);
    expect(action.slots.every((s) => !s.stowed)).toBe(true);
    expect(action.slots.some((s) => s.binding.kind === 'button' && s.binding.button === 'LEFT_SHOULDER')).toBe(true);
    expect(action.slots.some((s) => s.binding.kind === 'button' && s.binding.button === 'RIGHT_SHOULDER')).toBe(true);
    expect(action.slots.some((s) => s.binding.kind === 'button' && s.binding.button === 'LEFT_THUMB')).toBe(true);
    expect(action.slots.some((s) => s.binding.kind === 'trigger' && s.binding.side === 'right' && s.dragCamera)).toBe(true);
    expect(action.slots.some((s) => s.binding.kind === 'trigger' && s.binding.side === 'left' && s.dragCamera)).toBe(true);
  });

  it('keeps core ABXY placement consistent between party and action layouts', () => {
    const party = getBuiltinMobileProfile('builtin:party_general');
    const action = getBuiltinMobileProfile('builtin:action_general');
    const findKey = (p: typeof party, btn: string) =>
      p.slots.find((s) => s.binding.kind === 'button' && s.binding.button === btn);
    expect(findKey(party, 'A')?.cornerStyle).toBe('br_primary');
    expect(findKey(action, 'A')?.cornerStyle).toBe('br_primary');
    expect(findKey(party, 'X')?.cornerStyle).toBe('bl_wing');
    expect(findKey(action, 'X')?.cornerStyle).toBe('bl_wing');
    expect(findKey(party, 'B')?.x).toBeGreaterThan(findKey(action, 'Y')!.x);
    expect(findKey(party, 'Y')?.y).toBeLessThan(findKey(party, 'A')!.y);
    expect(findKey(action, 'Y')?.y).toBeLessThan(findKey(action, 'A')!.y);
  });

  it('has ZERO hit-zone overlaps across all builtin profiles on 844x390 and 667x375 and all button sizes', () => {
    const viewports = [
      { w: 844, h: 390 },
      { w: 667, h: 375 },
    ];
    const sizes = [
      BUTTON_SIZE_SCALE.small,
      BUTTON_SIZE_SCALE.standard,
      BUTTON_SIZE_SCALE.large,
    ];
    for (const profile of BUILTIN_MOBILE_PROFILES) {
      for (const vp of viewports) {
        for (const scale of sizes) {
          const overlaps = detectLayoutOverlaps(profile.slots, vp.w, vp.h, scale);
          expect(
            overlaps,
            `${profile.id} @ ${vp.w}x${vp.h} scale=${scale} overlapped: ${JSON.stringify(overlaps)}`,
          ).toEqual([]);
        }
      }
    }
  });

  it('detects overlapping slots accurately when two slots collide', () => {
    const overlaps = detectLayoutOverlaps(
      [
        {
          id: 'a',
          x: 70,
          y: 70,
          tier: 'primary',
          scale: 1,
          visible: true,
          binding: { kind: 'button', button: 'A' },
        },
        {
          id: 'b',
          x: 73,
          y: 70,
          tier: 'secondary',
          scale: 1,
          visible: true,
          binding: { kind: 'button', button: 'B' },
        },
      ],
      844,
      390,
      1,
    );
    expect(overlaps).toEqual([['a', 'b']]);
  });

  it('sanitizes out-of-range coordinates, invalid bindings, legacy toggle flag, and oversized combos', () => {
    const sanitized = sanitizeMobileProfile({
      id: 'user:bad_test',
      name: '测试脏数据',
      slots: [
        {
          id: 's1',
          x: 999,
          y: -12,
          tier: 'primary',
          scale: 0.1,
          visible: true,
          toggle: true,
          label: '这是一个超过四字的超长标签',
          binding: {
            kind: 'combo',
            buttons: ['A', 'A', 'B', 'X', 'Y', 'START', 'FAKE_KEY'],
            triggers: ['left', 'right', 'bad'],
          },
        },
        {
          id: 's2',
          x: 50,
          y: 50,
          tier: 'mini',
          scale: 1,
          visible: true,
          binding: { kind: 'button', button: 'NOT_A_KEY' },
        },
      ],
      leftStick: { zoneWidthPct: 90, travel: 200 },
      swipeCamera: { sensitivity: 99, gameDeadzoneComp: 0.9 },
    })!;

    expect(sanitized.slots).toHaveLength(1);
    expect(sanitized.slots[0].x).toBe(95);
    expect(sanitized.slots[0].y).toBe(5);
    expect(sanitized.slots[0].scale).toBe(0.65);
    expect(sanitized.slots[0].latchMode).toBe('toggle');
    expect(Array.from(sanitized.slots[0].label ?? '')).toHaveLength(4);
    expect(sanitized.slots[0].binding).toEqual({
      kind: 'combo',
      buttons: ['A', 'B', 'X', 'Y'],
      triggers: ['left', 'right'],
    });
    expect(sanitized.leftStick.zoneWidthPct).toBe(55);
    expect(sanitized.leftStick.travel).toBe(72);
    expect(sanitized.swipeCamera.sensitivity).toBe(2.5);
    expect(sanitized.swipeCamera.gameDeadzoneComp).toBe(0.3);
  });

  it('round-trips profile JSON and Base64Url share payloads', () => {
    const original = getBuiltinMobileProfile('builtin:action_general');
    original.name = '泡姆泡姆-自定';
    const json = exportProfileToJson(original);
    const fromJson = importProfileFromJson(json);
    expect(fromJson.name).toBe('泡姆泡姆-自定');
    expect(fromJson.slots.length).toBe(original.slots.length);
    expect(fromJson.isBuiltin).toBe(false);

    const encoded = encodeSharePayload(original);
    const decoded = decodeSharePayload(encoded);
    expect(decoded.name).toBe('泡姆泡姆-自定');
    expect(decoded.mode).toBe('action_zone');
    expect(decoded.cameraMode).toBe('swipe');
    expect(decoded.swipeCamera).toEqual(original.swipeCamera);
    expect(decoded.leftStick).toEqual(original.leftStick);
    expect(decoded.slots).toEqual(original.slots);
  });
});

describe('computeStickStep', () => {
  it('pulls floating origin behind thumb beyond radius and clamps to bounds', () => {
    const step = computeStickStep({
      pointerX: 250,
      pointerY: 100,
      originX: 100,
      originY: 100,
      radius: 50,
      deadzone: 0.1,
      sensitivity: 1,
      followOrigin: true,
      bounds: { minX: 60, maxX: 180, minY: 60, maxY: 200 },
    });
    expect(step.originX).toBe(180);
    expect(step.originY).toBe(100);
    expect(step.knobX).toBeCloseTo(50, 4);
    expect(step.hitRim).toBe(true);
    expect(step.x).toBeCloseTo(1, 4);
  });

  it('keeps origin fixed when followOrigin is false and scales travel radius', () => {
    const step = computeStickStep({
      pointerX: 160,
      pointerY: 100,
      originX: 100,
      originY: 100,
      radius: 80,
      deadzone: 0,
      sensitivity: 1,
      followOrigin: false,
    });
    expect(step.originX).toBe(100);
    expect(step.knobX).toBe(60);
    expect(step.deflection).toBeCloseTo(0.75, 4);
    expect(step.hitRim).toBe(false);
    expect(step.x).toBeCloseTo(0.75, 4);
  });

  it('leashes floating origin drift within maxFollowDrift around initial touchdown anchor', () => {
    const step = computeStickStep({
      pointerX: 300,
      pointerY: 100,
      originX: 100,
      originY: 100,
      radius: 50,
      deadzone: 0.1,
      sensitivity: 1,
      followOrigin: true,
      anchorX: 100,
      anchorY: 100,
      maxFollowDrift: 24,
    });
    expect(Math.hypot(step.originX - 100, step.originY - 100)).toBeLessThanOrEqual(24.001);
    expect(step.originX).toBeCloseTo(124, 4);
    expect(step.originY).toBeCloseTo(100, 4);
    expect(step.knobX).toBeCloseTo(50, 4);
    expect(step.hitRim).toBe(true);
  });
});

describe('TouchSafeSlider helpers', () => {
  it('snaps slider values cleanly without floating-point drift', () => {
    expect(snapSliderValue(0.15 + 0.05, 0, 1, 0.05)).toBe(0.2);
    expect(snapSliderValue(0.174, 0, 0.35, 0.01)).toBe(0.17);
    expect(snapSliderValue(99, 38, 72, 2)).toBe(72);
    expect(snapSliderValue(12, 38, 72, 2)).toBe(38);
  });

  it('yields vertical scroll gestures and locks deliberate horizontal drags', () => {
    expect(decideSliderGesture(2, 12, false)).toBe('scroll');
    expect(decideSliderGesture(4, -7, true)).toBe('scroll');
    expect(decideSliderGesture(12, 3, false)).toBe('drag');
    expect(decideSliderGesture(-5, 1, true)).toBe('drag');
    expect(decideSliderGesture(3, 2, false)).toBe('pending');
  });
});

describe('HapticsController', () => {
  it('triggers crisp Android button taps and ignores non-Android or off mode', () => {
    const calls: Array<number | number[]> = [];
    let now = 1000;
    const haptics = new HapticsController({
      vibrateFn: (p) => {
        calls.push(p);
        return true;
      },
      nowFn: () => now,
    });

    haptics.setClientType('web-ios');
    haptics.triggerButtonTap('normal');
    expect(calls).toHaveLength(0);

    haptics.setClientType('web-android');
    haptics.setButtonHaptics('light');
    haptics.triggerButtonTap('normal');
    now += 30;
    haptics.triggerButtonTap('heavy');
    now += 30;
    haptics.setButtonHaptics('medium');
    haptics.triggerButtonTap('tick');
    expect(calls).toEqual([9, 13, 10]);

    haptics.setButtonHaptics('off');
    now += 50;
    haptics.triggerButtonTap('normal');
    expect(calls).toHaveLength(3);
  });

  it('protects active game rumble from being cancelled by button taps', () => {
    const calls: Array<number | number[]> = [];
    let now = 1000;
    const haptics = new HapticsController({
      vibrateFn: (p) => {
        calls.push(p);
        return true;
      },
      nowFn: () => now,
    });

    haptics.setClientType('web-android');
    haptics.triggerGameRumble(200, 0);
    expect(calls).toHaveLength(1);

    now += 40;
    haptics.triggerButtonTap('normal');
    expect(calls).toHaveLength(1);

    haptics.triggerGameRumble(0, 0);
    expect(calls[calls.length - 1]).toBe(0);
    now += 30;
    haptics.triggerButtonTap('normal');
    expect(calls[calls.length - 1]).toBe(9);
  });
});
