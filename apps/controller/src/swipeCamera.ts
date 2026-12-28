import { DEFAULT_SWIPE_CAMERA_CONFIG, type SwipeCameraConfig } from './mobileLayouts.js';

export interface CameraVector {
  x: number;
  y: number;
}

export interface CameraDecayResult {
  x: number;
  y: number;
  active: boolean;
}

export interface SwipeCameraOptions {
  tauSmoothMs?: number;
  jitterThresholdPx?: number;
  stopGraceMs?: number;
  edgeZonePx?: number;
  edgeActivationTravelPx?: number;
  baseRefSpeed?: number;
}

const DEFAULT_OPTIONS: Required<SwipeCameraOptions> = {
  tauSmoothMs: 12,
  jitterThresholdPx: 0.45,
  stopGraceMs: 22,
  edgeZonePx: 22,
  edgeActivationTravelPx: 8,
  baseRefSpeed: 1.35,
};

const STATIONARY_RESET_MS = 48;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

/**
 * Pure physics engine translating discrete touch swipe deltas into smooth,
 * frame-rate-independent Xbox Right Stick angular velocity outputs.
 *
 * Uses an anchor-based displacement accumulator so slow swipes on 120Hz/240Hz
 * touchscreens never get swallowed by the per-frame jitter threshold.
 */
export class SwipeCameraEngine {
  private config: SwipeCameraConfig;
  private readonly opts: Required<SwipeCameraOptions>;

  private activePointerId: number | null = null;
  private anchorX = 0;
  private anchorY = 0;
  private anchorMs = 0;
  private lastX = 0;
  private lastEventMs = 0;
  private lastValidMoveMs = 0;
  private lastValidDx = 0;
  private allowLeftEdge = false;
  private boundsWidth = 1;
  private cumulativeTravel = 0;
  private smoothVx = 0;
  private smoothVy = 0;
  private outX = 0;
  private outY = 0;

  constructor(
    config: SwipeCameraConfig = DEFAULT_SWIPE_CAMERA_CONFIG,
    options?: SwipeCameraOptions,
  ) {
    this.config = { ...config };
    this.opts = { ...DEFAULT_OPTIONS, ...options };
  }

  public updateConfig(config: SwipeCameraConfig): void {
    this.config = { ...config };
    if (!config.enabled) {
      this.reset();
    }
  }

  public getActivePointerId(): number | null {
    return this.activePointerId;
  }

  public getOutput(): CameraVector {
    return { x: this.outX, y: this.outY };
  }

  public beginPointer(
    pointerId: number,
    x: number,
    y: number,
    nowMs: number,
    boundsWidth: number,
    allowLeftEdge = false,
  ): boolean {
    if (!this.config.enabled) return false;
    if (this.activePointerId !== null && this.activePointerId !== pointerId) {
      return false;
    }
    this.activePointerId = pointerId;
    this.anchorX = x;
    this.anchorY = y;
    this.anchorMs = nowMs;
    this.lastX = x;
    this.lastEventMs = nowMs;
    this.lastValidMoveMs = nowMs;
    this.lastValidDx = 0;
    this.allowLeftEdge = allowLeftEdge;
    this.boundsWidth = Math.max(1, boundsWidth);
    this.cumulativeTravel = 0;
    this.smoothVx = 0;
    this.smoothVy = 0;
    this.outX = 0;
    this.outY = 0;
    return true;
  }

  private recomputeOutputFromVelocity(): void {
    const speedMag = Math.hypot(this.smoothVx, this.smoothVy);
    const refSpeed = this.opts.baseRefSpeed / Math.max(0.4, this.config.sensitivity);
    const normMag = speedMag / refSpeed;

    if (normMag < 0.015 || speedMag === 0) {
      this.outX = 0;
      this.outY = 0;
    } else {
      const curved = Math.min(1, Math.pow(normMag, this.config.accelerationGamma));
      const dc = this.config.gameDeadzoneComp;
      const outMag = dc + (1 - dc) * curved;
      this.outX = (this.smoothVx / speedMag) * outMag;
      this.outY = (this.smoothVy / speedMag) * outMag;
    }
  }

  public movePointer(
    pointerId: number,
    x: number,
    y: number,
    nowMs: number,
    boundsWidth?: number,
  ): CameraVector | null {
    if (this.activePointerId !== pointerId) return null;
    if (boundsWidth !== undefined && boundsWidth > 0) {
      this.boundsWidth = boundsWidth;
    }

    const dx = x - this.anchorX;
    const dy = y - this.anchorY;
    const rawDist = Math.hypot(dx, dy);
    const anchorDt = nowMs - this.anchorMs;
    const eventDt = clamp(nowMs - this.lastEventMs, 1, 50);

    this.lastX = x;
    this.lastEventMs = nowMs;

    if (rawDist >= this.opts.jitterThresholdPx) {
      const dt = clamp(anchorDt, 2, 80);
      const rawVx = dx / dt;
      // Default: swipe up (dy < 0) maps to positive right-stick Y.
      const rawVy = (this.config.invertY ? dy : -dy) / dt;

      this.anchorX = x;
      this.anchorY = y;
      this.anchorMs = nowMs;
      this.lastValidMoveMs = nowMs;
      this.lastValidDx = dx;
      this.cumulativeTravel += rawDist;

      const alpha = 1 - Math.exp(-dt / this.opts.tauSmoothMs);
      this.smoothVx += alpha * (rawVx - this.smoothVx);
      this.smoothVy += alpha * (rawVy - this.smoothVy);
      this.recomputeOutputFromVelocity();
    } else if (anchorDt > STATIONARY_RESET_MS) {
      // Finger genuinely hovered in place for > 48ms: reset anchor and decay velocity to zero.
      this.anchorX = x;
      this.anchorY = y;
      this.anchorMs = nowMs;
      const alpha = 1 - Math.exp(-eventDt / this.opts.tauSmoothMs);
      this.smoothVx += alpha * (0 - this.smoothVx);
      this.smoothVy += alpha * (0 - this.smoothVy);
      this.recomputeOutputFromVelocity();
    }
    // Otherwise: still accumulating sub-threshold travel between high-refresh samples.
    // Keep anchor and velocity intact so the next frame crosses jitterThresholdPx smoothly.

    return { x: this.outX, y: this.outY };
  }

  /**
   * Called from rAF loop while camera is active or decaying.
   * Returns `active: false` once output settles to exact (0, 0).
   */
  public tickDecay(nowMs: number, frameDtMs: number): CameraDecayResult {
    // Check directional edge-hold turn if enabled and pointer is held at an allowed edge.
    if (
      this.activePointerId !== null &&
      this.config.edgeHoldTurn &&
      this.cumulativeTravel >= this.opts.edgeActivationTravelPx
    ) {
      if (this.allowLeftEdge && this.lastX <= this.opts.edgeZonePx && this.lastValidDx < -0.1) {
        this.outX = -this.config.edgeTurnSpeed;
        this.outY = 0;
        return { x: this.outX, y: this.outY, active: true };
      }
      if (this.lastX >= this.boundsWidth - this.opts.edgeZonePx && this.lastValidDx > 0.1) {
        this.outX = this.config.edgeTurnSpeed;
        this.outY = 0;
        return { x: this.outX, y: this.outY, active: true };
      }
    }

    if (nowMs - this.lastValidMoveMs <= this.opts.stopGraceMs) {
      return {
        x: this.outX,
        y: this.outY,
        active: this.activePointerId !== null || Math.hypot(this.outX, this.outY) >= 0.02,
      };
    }

    const dt = clamp(frameDtMs, 1, 100);
    const decay = Math.exp(-dt / Math.max(10, this.config.stopDecayMs));
    this.smoothVx *= decay;
    this.smoothVy *= decay;
    this.outX *= decay;
    this.outY *= decay;

    if (Math.hypot(this.outX, this.outY) < 0.02) {
      this.outX = 0;
      this.outY = 0;
      this.smoothVx = 0;
      this.smoothVy = 0;
      return {
        x: 0,
        y: 0,
        active: this.activePointerId !== null,
      };
    }

    return {
      x: this.outX,
      y: this.outY,
      active: true,
    };
  }

  public endPointer(pointerId: number): CameraVector | null {
    if (this.activePointerId !== pointerId) return null;
    return this.reset();
  }

  public reset(): CameraVector {
    this.activePointerId = null;
    this.lastValidDx = 0;
    this.allowLeftEdge = false;
    this.cumulativeTravel = 0;
    this.smoothVx = 0;
    this.smoothVy = 0;
    this.outX = 0;
    this.outY = 0;
    return { x: 0, y: 0 };
  }
}
