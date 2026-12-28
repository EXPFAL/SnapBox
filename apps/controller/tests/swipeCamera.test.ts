import { describe, expect, it } from 'vitest';
import { DEFAULT_SWIPE_CAMERA_CONFIG } from '../src/mobileLayouts.js';
import { SwipeCameraEngine } from '../src/swipeCamera.js';

describe('SwipeCameraEngine', () => {
  it('filters sub-threshold jitter noise (< 0.45px)', () => {
    const engine = new SwipeCameraEngine(DEFAULT_SWIPE_CAMERA_CONFIG);
    engine.beginPointer(1, 100, 100, 0, 400);
    const out1 = engine.movePointer(1, 100.2, 100.15, 16, 400)!;
    const out2 = engine.movePointer(1, 100.05, 100.0, 32, 400)!;
    expect(out1).toEqual({ x: 0, y: 0 });
    expect(out2).toEqual({ x: 0, y: 0 });
  });

  it('produces frame-rate-independent smoothed output across 60Hz and 120Hz', () => {
    const speedPxPerMs = 0.8;
    const sim = (dtMs: number) => {
      const engine = new SwipeCameraEngine(DEFAULT_SWIPE_CAMERA_CONFIG);
      engine.beginPointer(1, 0, 100, 0, 500);
      let x = 0;
      let t = 0;
      let last = { x: 0, y: 0 };
      while (t < 200) {
        t += dtMs;
        x += speedPxPerMs * dtMs;
        last = engine.movePointer(1, x, 100, t, 500)!;
      }
      return last;
    };

    const at60 = sim(16.67);
    const at120 = sim(8.33);
    expect(Math.abs(at60.x - at120.x)).toBeLessThan(0.03);
    expect(Math.abs(at60.y - at120.y)).toBeLessThan(0.01);
  });

  it('keeps slow swipes consistent and non-zero across 60Hz, 120Hz, and 240Hz', () => {
    const speedPxPerMs = 0.055;
    const sim = (dtMs: number) => {
      const engine = new SwipeCameraEngine(DEFAULT_SWIPE_CAMERA_CONFIG);
      engine.beginPointer(1, 100, 100, 0, 500);
      let x = 100;
      let t = 0;
      let last = { x: 0, y: 0 };
      while (t < 200) {
        t += dtMs;
        x += speedPxPerMs * dtMs;
        last = engine.movePointer(1, x, 100, t, 500)!;
      }
      return last;
    };

    const at60 = sim(16.67);
    const at120 = sim(8.33);
    const at240 = sim(4.17);
    expect(at60.x).toBeGreaterThan(0.15);
    expect(at120.x).toBeGreaterThan(0.15);
    expect(at240.x).toBeGreaterThan(0.15);
    expect(Math.abs(at60.x - at120.x)).toBeLessThan(0.03);
    expect(Math.abs(at120.x - at240.x)).toBeLessThan(0.03);
    expect(Math.abs(at60.x - at240.x)).toBeLessThan(0.03);
  });

  it('compensates for PC game built-in deadzone on gentle swipes', () => {
    const config = { ...DEFAULT_SWIPE_CAMERA_CONFIG, gameDeadzoneComp: 0.14 };
    const engine = new SwipeCameraEngine(config);
    engine.beginPointer(1, 100, 100, 0, 400);
    // Gentle slow rightward swipe (~0.12 px/ms)
    const out = engine.movePointer(1, 102, 100, 16, 400)!;
    const mag = Math.hypot(out.x, out.y);
    expect(mag).toBeGreaterThanOrEqual(0.14);
  });

  it('respects invertY flag', () => {
    const normal = new SwipeCameraEngine({ ...DEFAULT_SWIPE_CAMERA_CONFIG, invertY: false });
    normal.beginPointer(1, 100, 100, 0, 400);
    const upNormal = normal.movePointer(1, 100, 80, 16, 400)!;
    expect(upNormal.y).toBeGreaterThan(0);

    const inverted = new SwipeCameraEngine({ ...DEFAULT_SWIPE_CAMERA_CONFIG, invertY: true });
    inverted.beginPointer(1, 100, 100, 0, 400);
    const upInverted = inverted.movePointer(1, 100, 80, 16, 400)!;
    expect(upInverted.y).toBeLessThan(0);
  });

  it('decays smoothly after stop grace period and settles to exact zero', () => {
    const engine = new SwipeCameraEngine(DEFAULT_SWIPE_CAMERA_CONFIG);
    engine.beginPointer(1, 100, 100, 0, 400);
    const initial = engine.movePointer(1, 140, 100, 16, 400)!;
    expect(initial.x).toBeGreaterThan(0.5);

    // Within 22ms grace period: stays steady
    const inGrace = engine.tickDecay(30, 14);
    expect(inGrace.x).toBeCloseTo(initial.x, 4);

    // After grace period: exponential decay toward zero within ~120ms
    let t = 38;
    let res = { x: initial.x, y: 0, active: true };
    for (let i = 0; i < 12; i += 1) {
      t += 16;
      res = engine.tickDecay(t, 16);
    }
    expect(Math.hypot(res.x, res.y)).toBeLessThan(0.05);

    // Finish settling
    for (let i = 0; i < 6; i += 1) {
      t += 16;
      res = engine.tickDecay(t, 16);
    }
    expect(res.x).toBe(0);
    expect(res.y).toBe(0);
  });

  it('hard-zeros immediately on endPointer and reset', () => {
    const engine = new SwipeCameraEngine(DEFAULT_SWIPE_CAMERA_CONFIG);
    engine.beginPointer(1, 100, 100, 0, 400);
    engine.movePointer(1, 140, 100, 16, 400);
    expect(engine.endPointer(1)).toEqual({ x: 0, y: 0 });
    expect(engine.getActivePointerId()).toBeNull();
    expect(engine.getOutput()).toEqual({ x: 0, y: 0 });

    engine.beginPointer(2, 100, 100, 100, 400);
    engine.movePointer(2, 150, 100, 116, 400);
    expect(engine.reset()).toEqual({ x: 0, y: 0 });
    expect(engine.getActivePointerId()).toBeNull();
  });

  it('does not trigger left edge-hold turn at screen center when allowLeftEdge is false', () => {
    const engine = new SwipeCameraEngine({
      ...DEFAULT_SWIPE_CAMERA_CONFIG,
      edgeHoldTurn: true,
      edgeTurnSpeed: 0.45,
    });
    engine.beginPointer(1, 50, 100, 0, 400, false);
    engine.movePointer(1, 10, 100, 16, 400); // travel = 40px, inside left 22px edge

    let res = engine.tickDecay(60, 16);
    for (let i = 0; i < 16; i += 1) {
      res = engine.tickDecay(76 + i * 16, 16);
    }
    expect(res.x).toBe(0);
    expect(res.y).toBe(0);
  });

  it('allows left edge-hold only when allowLeftEdge is true and stops on moving away', () => {
    const engine = new SwipeCameraEngine({
      ...DEFAULT_SWIPE_CAMERA_CONFIG,
      edgeHoldTurn: true,
      edgeTurnSpeed: 0.45,
    });
    engine.beginPointer(1, 50, 100, 0, 400, true);
    engine.movePointer(1, 10, 100, 16, 400);
    expect(engine.tickDecay(60, 16).x).toBeCloseTo(-0.45, 4);

    // Move rightward even slightly while still near the left edge -> direction guard releases turn
    engine.movePointer(1, 18, 100, 76, 400);
    let res = engine.tickDecay(140, 16);
    expect(res.x).not.toBeCloseTo(-0.45, 2);
    for (let i = 0; i < 16; i += 1) {
      res = engine.tickDecay(156 + i * 16, 16);
    }
    expect(res.x).toBe(0);
  });

  it('engages right edge-hold turn only with rightward travel and releases on leaving edge', () => {
    const engine = new SwipeCameraEngine({
      ...DEFAULT_SWIPE_CAMERA_CONFIG,
      edgeHoldTurn: true,
      edgeTurnSpeed: 0.45,
    });
    engine.beginPointer(1, 350, 100, 0, 400);
    engine.movePointer(1, 390, 100, 16, 400); // travel = 40px, inside right 22px edge

    const edge = engine.tickDecay(60, 16);
    expect(edge.x).toBeCloseTo(0.45, 4);
    expect(edge.y).toBe(0);
    expect(edge.active).toBe(true);

    // Move back inside center -> leaves edge-hold and decays to 0
    engine.movePointer(1, 300, 100, 76, 400);
    const afterLeave = engine.tickDecay(140, 16);
    expect(afterLeave.x).not.toBeCloseTo(0.45, 2);
    let settled = afterLeave;
    for (let i = 0; i < 16; i += 1) {
      settled = engine.tickDecay(156 + i * 16, 16);
    }
    expect(settled.x).toBe(0);
  });

  it('ignores secondary pointers while active pointer owns the camera', () => {
    const engine = new SwipeCameraEngine(DEFAULT_SWIPE_CAMERA_CONFIG);
    expect(engine.beginPointer(1, 100, 100, 0, 400)).toBe(true);
    expect(engine.beginPointer(2, 200, 100, 5, 400)).toBe(false);
    expect(engine.movePointer(2, 260, 100, 16, 400)).toBeNull();
    expect(engine.endPointer(2)).toBeNull();
    expect(engine.getActivePointerId()).toBe(1);
  });
});
