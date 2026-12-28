import {
  INPUT_FLAG_FORCE_NEUTRAL,
  INPUT_FRAME_BYTE_LENGTH,
  PROTOCOL_VERSION,
  RUMBLE_FRAME_BYTE_LENGTH,
  createNeutralInputState,
  decodeRumbleFrame,
  encodeInputFrame,
  parseServerControlMessage,
  serializeControlMessage,
  type ClientType,
  type InputState,
  type RumbleFeedback,
  type SlotIndex,
} from '@snapbox/protocol';
import { HapticsController, type ButtonHapticsMode, type ButtonTapWeight } from './haptics';

const DEVICE_ID_KEY = 'snapbox_device_id';
const NICKNAME_KEY = 'snapbox_nickname';

export type ConnectionPhase = 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface ControllerSessionState {
  phase: ConnectionPhase;
  slot: SlotIndex | null;
  roomLocked: boolean;
  previewMode: boolean;
  rttMs: number | null;
  errorMessage: string | null;
  rumble: RumbleFeedback;
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length > 0) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `sb-tmp-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getStoredNickname(): string {
  try {
    return window.localStorage.getItem(NICKNAME_KEY) ?? 'SnapPlayer';
  } catch {
    return 'SnapPlayer';
  }
}

export function saveNickname(nickname: string): void {
  try {
    window.localStorage.setItem(NICKNAME_KEY, nickname);
  } catch {
    // ignore storage quota errors
  }
}

export function detectClientType(): ClientType {
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && navigator.maxTouchPoints > 1)) {
    return 'web-ios';
  }
  if (/android/.test(ua)) {
    return 'web-android';
  }
  return 'web-other';
}

function resolveWsUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const override = params.get('ws');
  if (override) return override;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class SnapBoxConnection {
  private ws: WebSocket | null = null;
  private seq = 0;
  private readonly inputBuffer = new Uint8Array(INPUT_FRAME_BYTE_LENGTH);
  private readonly deviceId = getOrCreateDeviceId();
  private readonly clientType = detectClientType();
  private nickname = getStoredNickname();
  private lastPingSent = 0;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private terminal = false;
  private disposed = false;
  private readonly haptics = new HapticsController();
  private lastSentInput: {
    buttons: number;
    lt: number;
    rt: number;
    lx: number;
    ly: number;
    rx: number;
    ry: number;
    flags: number;
  } | null = null;
  private readonly onState: (state: ControllerSessionState) => void;
  private state: ControllerSessionState = {
    phase: 'connecting',
    slot: null,
    roomLocked: false,
    previewMode: false,
    rttMs: null,
    errorMessage: null,
    rumble: { largeMotor: 0, smallMotor: 0, led: 0xff },
  };

  constructor(onState: (state: ControllerSessionState) => void) {
    this.onState = onState;
    this.haptics.setClientType(this.clientType);
    this.bindLifecycleEvents();
    this.connect();
  }

  private emit(patch: Partial<ControllerSessionState>): void {
    this.state = { ...this.state, ...patch };
    this.onState(this.state);
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.sendForceNeutral();
    }
  };

  private handleBlur = (): void => {
    this.sendForceNeutral();
  };

  private bindLifecycleEvents(): void {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('pagehide', this.handleBlur);
  }

  private unbindLifecycleEvents(): void {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pagehide', this.handleBlur);
  }

  public setNickname(name: string): void {
    const trimmed = name.trim() || 'SnapPlayer';
    this.nickname = trimmed;
    saveNickname(trimmed);
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.haptics.setGameRumbleEnabled(enabled);
  }

  public setButtonHaptics(mode: ButtonHapticsMode): void {
    this.haptics.setButtonHaptics(mode);
  }

  public triggerButtonTap(weight: ButtonTapWeight): void {
    this.haptics.triggerButtonTap(weight);
  }

  public manualReconnect(): void {
    this.terminal = false;
    this.reconnectAttempt = 0;
    this.lastSentInput = null;
    this.clearTimers();
    this.closeSocket();
    this.connect();
  }

  public sendInput(partial: Omit<InputState, 'seq' | 'flags'>, flags = 0): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const prev = this.lastSentInput;
    if (
      prev &&
      prev.buttons === partial.buttons &&
      prev.lt === partial.lt &&
      prev.rt === partial.rt &&
      prev.lx === partial.lx &&
      prev.ly === partial.ly &&
      prev.rx === partial.rx &&
      prev.ry === partial.ry &&
      prev.flags === flags
    ) {
      return;
    }
    this.lastSentInput = {
      buttons: partial.buttons,
      lt: partial.lt,
      rt: partial.rt,
      lx: partial.lx,
      ly: partial.ly,
      rx: partial.rx,
      ry: partial.ry,
      flags,
    };
    this.seq = (this.seq + 1) & 0xffff;
    encodeInputFrame(
      {
        seq: this.seq,
        buttons: partial.buttons,
        lt: partial.lt,
        rt: partial.rt,
        lx: partial.lx,
        ly: partial.ly,
        rx: partial.rx,
        ry: partial.ry,
        flags,
      },
      this.inputBuffer,
    );
    this.ws.send(this.inputBuffer);
  }

  public sendForceNeutral(): void {
    this.lastSentInput = null;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.seq = (this.seq + 1) & 0xffff;
    encodeInputFrame(createNeutralInputState(this.seq, INPUT_FLAG_FORCE_NEUTRAL), this.inputBuffer);
    this.ws.send(this.inputBuffer);
  }

  private triggerVibration(largeMotor: number, smallMotor: number): void {
    this.haptics.triggerGameRumble(largeMotor, smallMotor);
  }

  private connect(): void {
    if (this.disposed) return;
    this.emit({
      phase: this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting',
      errorMessage: null,
    });

    let ws: WebSocket;
    try {
      ws = new WebSocket(resolveWsUrl());
      ws.binaryType = 'arraybuffer';
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      ws.send(
        serializeControlMessage({
          type: 'hello',
          protocolVersion: PROTOCOL_VERSION,
          deviceId: this.deviceId,
          nickname: this.nickname,
          clientType: this.clientType,
          userAgent: navigator.userAgent,
        }),
      );
      this.startPingLoop();
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      if (event.data instanceof ArrayBuffer) {
        if (event.data.byteLength === RUMBLE_FRAME_BYTE_LENGTH) {
          try {
            const rumble = decodeRumbleFrame(event.data);
            this.triggerVibration(rumble.largeMotor, rumble.smallMotor);
            this.emit({ rumble });
          } catch {
            // ignore malformed binary frame
          }
        }
        return;
      }

      if (typeof event.data !== 'string') return;
      try {
        const msg = parseServerControlMessage(event.data);
        switch (msg.type) {
          case 'welcome':
            this.reconnectAttempt = 0;
            this.emit({
              phase: 'connected',
              slot: msg.slot,
              roomLocked: msg.roomLocked,
              previewMode: msg.previewMode,
              errorMessage: null,
            });
            break;
          case 'slot_update':
            this.emit({ slot: msg.slot });
            break;
          case 'room_lock':
            this.emit({ roomLocked: msg.locked });
            break;
          case 'ping':
            ws.send(serializeControlMessage({ type: 'pong', ts: msg.ts }));
            break;
          case 'pong':
            if (this.lastPingSent > 0) {
              const rtt = Math.max(0, performance.now() - this.lastPingSent);
              this.emit({ rttMs: Math.round(rtt * 10) / 10 });
            }
            break;
          case 'kick':
            this.terminal = true;
            this.emit({
              phase: 'error',
              errorMessage: `已被主机移出：${msg.reason}`,
            });
            break;
          case 'error':
            if (
              msg.code === 'ROOM_FULL' ||
              msg.code === 'ROOM_LOCKED' ||
              msg.code === 'VERSION_MISMATCH' ||
              msg.code === 'DUPLICATE_SESSION'
            ) {
              this.terminal = true;
            }
            this.emit({ phase: 'error', errorMessage: msg.message });
            break;
        }
      } catch {
        // ignore unknown server messages
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.stopPingLoop();
      this.ws = null;
      if (!this.disposed && !this.terminal) {
        this.scheduleReconnect();
      }
    };

    ws.onerror = () => {
      // onclose will handle reconnection
    };
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      this.lastPingSent = performance.now();
      this.ws.send(serializeControlMessage({ type: 'ping', ts: Date.now() }));
    }, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.terminal) return;
    this.reconnectAttempt += 1;
    const delay = Math.min(3000, 400 + this.reconnectAttempt * 350);
    this.emit({ phase: 'reconnecting' });
    this.reconnectTimer = window.setTimeout(() => {
      this.connect();
    }, delay);
  }

  private clearTimers(): void {
    this.stopPingLoop();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocket(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.sendForceNeutral();
    this.clearTimers();
    this.unbindLifecycleEvents();
    this.closeSocket();
  }
}
