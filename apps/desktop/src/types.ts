import type { ClientType, PlayerSlotState } from '@snapbox/protocol';

export type DriverStatus =
  | { mode: 'connected' }
  | { mode: 'previewMode'; reason: string };

export interface InputTelemetry {
  seq: number;
  buttons: number;
  lt: number;
  rt: number;
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  flags: number;
}

export interface RumbleTelemetry {
  largeMotor: number;
  smallMotor: number;
  led: number;
}

export interface SlotTelemetry {
  slot: 0 | 1 | 2 | 3;
  state: PlayerSlotState;
  nickname: string | null;
  clientType: ClientType | null;
  rttMs: number | null;
  graceRemainingSec: number | null;
  input: InputTelemetry;
  rumble: RumbleTelemetry;
}

export interface RoomSnapshot {
  protocolVersion: number;
  serverVersion: string;
  serverPort: number;
  selectedIp: string;
  bindError: string | null;
  roomLocked: boolean;
  driverStatus: DriverStatus;
  gracePeriodMs: number;
  slots: SlotTelemetry[];
}

export interface NetworkInterfaceInfo {
  name: string;
  ip: string;
  isPreferred: boolean;
  isVirtual: boolean;
}

export type VigemServiceState = 'running' | 'stopped' | 'notInstalled' | 'unknown';

export interface SystemDiagnostics {
  vigemServiceState: VigemServiceState;
  firewallRuleInstalled: boolean;
  minimizeToTray: boolean;
}
