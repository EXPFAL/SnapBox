import {
  ButtonMask,
  normalizeAxisToI16,
  normalizeTriggerToU8,
  type InputState,
} from '@snapbox/protocol';

export interface Vector2 {
  x: number;
  y: number;
}

export type StickSide = 'left' | 'right';
export type TriggerSide = 'left' | 'right';

export type AggregatedInput = Omit<InputState, 'seq' | 'flags'>;

/**
 * Apply radial deadzone, magnitude clamping, and response curve sensitivity to
 * a normalized analog stick vector ([-1, 1] per axis).
 */
export function applyStickCurve(
  nx: number,
  ny: number,
  deadzone: number,
  sensitivity: number,
): Vector2 {
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
    return { x: 0, y: 0 };
  }
  const dz = Math.max(0, Math.min(0.6, Number.isFinite(deadzone) ? deadzone : 0));
  const sens = Math.max(0.25, Math.min(3, Number.isFinite(sensitivity) ? sensitivity : 1));

  const rawMag = Math.hypot(nx, ny);
  if (rawMag <= dz || rawMag === 0) {
    return { x: 0, y: 0 };
  }

  const clampedMag = Math.min(1, rawMag);
  const rescaled = (clampedMag - dz) / (1 - dz);
  const curved = Math.pow(rescaled, 1 / sens);
  const scale = curved / rawMag;

  return {
    x: nx * scale,
    y: ny * scale,
  };
}

export interface StickBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface StickStepInput {
  pointerX: number;
  pointerY: number;
  originX: number;
  originY: number;
  radius: number;
  deadzone: number;
  sensitivity: number;
  followOrigin: boolean;
  bounds?: StickBounds;
}

export interface StickStepResult {
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  x: number;
  y: number;
  deflection: number;
  hitRim: boolean;
}

function clampRange(value: number, min: number, max: number): number {
  if (min > max) return (min + max) / 2;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Compute one step of analog stick physics.
 * When `followOrigin` is true and the thumb drags beyond `radius`, the stick
 * origin smoothly follows behind the thumb so direction reversals feel instant.
 */
export function computeStickStep(input: StickStepInput): StickStepResult {
  const safeRadius = Math.max(12, Number.isFinite(input.radius) ? input.radius : 44);
  let originX = input.originX;
  let originY = input.originY;
  let dx = input.pointerX - originX;
  let dy = input.pointerY - originY;
  let dist = Math.hypot(dx, dy);

  if (input.followOrigin && dist > safeRadius && dist > 0) {
    originX = input.pointerX - (dx / dist) * safeRadius;
    originY = input.pointerY - (dy / dist) * safeRadius;
    if (input.bounds) {
      originX = clampRange(originX, input.bounds.minX, input.bounds.maxX);
      originY = clampRange(originY, input.bounds.minY, input.bounds.maxY);
    }
    dx = input.pointerX - originX;
    dy = input.pointerY - originY;
    dist = Math.hypot(dx, dy);
  }

  let knobX = dx;
  let knobY = dy;
  if (dist > safeRadius && dist > 0) {
    knobX = (dx / dist) * safeRadius;
    knobY = (dy / dist) * safeRadius;
  }

  const deflection = Math.min(1, dist / safeRadius);
  const hitRim = deflection >= 0.96;
  const curved = applyStickCurve(
    knobX / safeRadius,
    -knobY / safeRadius,
    input.deadzone,
    input.sensitivity,
  );

  return {
    originX,
    originY,
    knobX,
    knobY,
    x: curved.x,
    y: curved.y,
    deflection,
    hitRim,
  };
}

/**
 * Resolve a D-Pad touch offset (screen coordinates: +dx right, +dy down) into
 * an 8-way XInput ButtonMask combination.
 */
export function resolveDpad8Way(dx: number, dy: number, deadRadius: number): number {
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist) || dist < deadRadius) {
    return 0;
  }

  // Convert screen Y (+down) to math Y (+up), yielding angle in [-PI, PI].
  const angle = Math.atan2(-dy, dx);
  const octant = Math.round(angle / (Math.PI / 4));
  const normalized = ((octant % 8) + 8) % 8;

  switch (normalized) {
    case 0:
      return ButtonMask.DPAD_RIGHT;
    case 1:
      return ButtonMask.DPAD_UP | ButtonMask.DPAD_RIGHT;
    case 2:
      return ButtonMask.DPAD_UP;
    case 3:
      return ButtonMask.DPAD_UP | ButtonMask.DPAD_LEFT;
    case 4:
      return ButtonMask.DPAD_LEFT;
    case 5:
      return ButtonMask.DPAD_DOWN | ButtonMask.DPAD_LEFT;
    case 6:
      return ButtonMask.DPAD_DOWN;
    case 7:
      return ButtonMask.DPAD_DOWN | ButtonMask.DPAD_RIGHT;
    default:
      return 0;
  }
}

/**
 * Pure multi-touch state aggregator indexed by `pointerId`.
 * Isolates every active finger across buttons, 8-way D-Pad, triggers, and sticks
 * so simultaneous touches never cross-fire or get stuck on partial release.
 */
export class TouchInputAggregator {
  private readonly buttonsByPointer = new Map<number, number>();
  private readonly dpadByPointer = new Map<number, number>();
  private readonly triggersByPointer = new Map<number, { side: TriggerSide; value: number }>();
  private readonly sticks: Record<StickSide, { pointerId: number; x: number; y: number } | null> = {
    left: null,
    right: null,
  };

  public setButton(pointerId: number, mask: number): void {
    this.buttonsByPointer.set(pointerId, mask);
  }

  public setDpad(pointerId: number, mask: number): void {
    this.dpadByPointer.set(pointerId, mask);
  }

  public setTrigger(pointerId: number, side: TriggerSide, value: number): void {
    const clamped = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    this.triggersByPointer.set(pointerId, { side, value: clamped });
  }

  public hasStickOwner(side: StickSide): boolean {
    return this.sticks[side] !== null;
  }

  public getStickOwner(side: StickSide): number | null {
    return this.sticks[side]?.pointerId ?? null;
  }

  /**
   * Claim or update an analog stick for `pointerId`.
   * Returns false if another pointer already owns this stick.
   */
  public setStick(pointerId: number, side: StickSide, x: number, y: number): boolean {
    const current = this.sticks[side];
    if (current !== null && current.pointerId !== pointerId) {
      return false;
    }
    this.sticks[side] = { pointerId, x, y };
    return true;
  }

  /**
   * Release all bindings associated with a single `pointerId`.
   * Returns true if any state changed.
   */
  public releasePointer(pointerId: number): boolean {
    let changed = false;
    if (this.buttonsByPointer.delete(pointerId)) changed = true;
    if (this.dpadByPointer.delete(pointerId)) changed = true;
    if (this.triggersByPointer.delete(pointerId)) changed = true;
    if (this.sticks.left?.pointerId === pointerId) {
      this.sticks.left = null;
      changed = true;
    }
    if (this.sticks.right?.pointerId === pointerId) {
      this.sticks.right = null;
      changed = true;
    }
    return changed;
  }

  public resetAll(): AggregatedInput {
    this.buttonsByPointer.clear();
    this.dpadByPointer.clear();
    this.triggersByPointer.clear();
    this.sticks.left = null;
    this.sticks.right = null;
    return this.getState();
  }

  public getState(): AggregatedInput {
    let buttons = 0;
    for (const mask of this.buttonsByPointer.values()) {
      buttons |= mask;
    }
    for (const mask of this.dpadByPointer.values()) {
      buttons |= mask;
    }

    let lt = 0;
    let rt = 0;
    for (const entry of this.triggersByPointer.values()) {
      if (entry.side === 'left' && entry.value > lt) {
        lt = entry.value;
      } else if (entry.side === 'right' && entry.value > rt) {
        rt = entry.value;
      }
    }

    const left = this.sticks.left;
    const right = this.sticks.right;

    return {
      buttons,
      lt: normalizeTriggerToU8(lt),
      rt: normalizeTriggerToU8(rt),
      lx: left ? normalizeAxisToI16(left.x) : 0,
      ly: left ? normalizeAxisToI16(left.y) : 0,
      rx: right ? normalizeAxisToI16(right.x) : 0,
      ry: right ? normalizeAxisToI16(right.y) : 0,
    };
  }
}
