import type { ClientType } from '@snapbox/protocol';

export type ButtonHapticsMode = 'off' | 'light' | 'medium';
export type ButtonTapWeight = 'tick' | 'normal' | 'heavy';

export type VibrateFn = (pattern: number | number[]) => boolean;

const TAP_DURATIONS: Record<Exclude<ButtonHapticsMode, 'off'>, Record<ButtonTapWeight, number>> = {
  light: {
    tick: 6,
    normal: 9,
    heavy: 13,
  },
  medium: {
    tick: 10,
    normal: 15,
    heavy: 22,
  },
};

/**
 * Coordinates Android vibration between game-driven dual-motor rumble and local
 * tactile button/stick feedback so crisp UI taps never cancel active game rumble.
 */
export class HapticsController {
  private clientType: ClientType = 'web-other';
  private gameRumbleEnabled = true;
  private buttonHaptics: ButtonHapticsMode = 'light';
  private lastRumbleAt = -Infinity;
  private lastTapAt = -Infinity;
  private gameRumbleActiveUntil = 0;
  private readonly vibrateFn: VibrateFn | null;
  private readonly nowFn: () => number;

  constructor(options?: { vibrateFn?: VibrateFn | null; nowFn?: () => number }) {
    if (options && 'vibrateFn' in options) {
      this.vibrateFn = options.vibrateFn ?? null;
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      this.vibrateFn = (pattern) => navigator.vibrate(pattern);
    } else {
      this.vibrateFn = null;
    }

    this.nowFn =
      options?.nowFn ??
      (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  }

  public setClientType(clientType: ClientType): void {
    this.clientType = clientType;
  }

  public setGameRumbleEnabled(enabled: boolean): void {
    this.gameRumbleEnabled = enabled;
    if (!enabled) {
      this.gameRumbleActiveUntil = 0;
      this.stopAll();
    }
  }

  public setButtonHaptics(mode: ButtonHapticsMode): void {
    this.buttonHaptics = mode;
  }

  public stopAll(): void {
    if (this.clientType !== 'web-android' || !this.vibrateFn) return;
    try {
      this.vibrateFn(0);
    } catch {
      // Ignore browser vibration errors
    }
  }

  public triggerGameRumble(largeMotor: number, smallMotor: number): void {
    if (this.clientType !== 'web-android' || !this.vibrateFn) return;

    if (!this.gameRumbleEnabled || (largeMotor <= 12 && smallMotor <= 12)) {
      this.gameRumbleActiveUntil = 0;
      this.stopAll();
      return;
    }

    const now = this.nowFn();
    if (now - this.lastRumbleAt < 55) return;
    this.lastRumbleAt = now;

    if (largeMotor >= smallMotor && largeMotor > 12) {
      const strength = Math.min(1, largeMotor / 255);
      const duration = Math.round(35 + strength * 85);
      this.gameRumbleActiveUntil = now + duration + 30;
      this.vibrateFn(duration);
    } else {
      this.gameRumbleActiveUntil = now + 52 + 30;
      this.vibrateFn([18, 16, 18]);
    }
  }

  public triggerButtonTap(weight: ButtonTapWeight): void {
    if (this.clientType !== 'web-android' || !this.vibrateFn) return;
    if (this.buttonHaptics === 'off') return;

    const now = this.nowFn();
    // Never interrupt active game rumble with UI tap feedback.
    if (now < this.gameRumbleActiveUntil) return;
    if (now - this.lastTapAt < 24) return;
    this.lastTapAt = now;

    const duration = TAP_DURATIONS[this.buttonHaptics][weight];
    try {
      this.vibrateFn(duration);
    } catch {
      // Ignore browser vibration errors
    }
  }
}
