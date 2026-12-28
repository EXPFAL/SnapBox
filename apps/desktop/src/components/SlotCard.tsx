import type { CSSProperties } from 'react';
import { ArrowLeftRight, Lock, LogOut, Plus, Smartphone, Vibrate, Wifi } from 'lucide-react';
import { SLOT_THEMES } from '@snapbox/protocol';
import type { SlotTelemetry } from '../types';
import { PixelPad } from './PixelPad';
import { GamepadVisualizer } from './GamepadVisualizer';

interface SlotCardProps {
  slot: SlotTelemetry;
  locked: boolean;
  onSwap: (from: number, to: number) => void;
  onKick: (slot: number) => void;
  onTestRumble: (slot: number) => void;
  onOpenQr: () => void;
}

function clientTypeLabel(type: SlotTelemetry['clientType']): string {
  switch (type) {
    case 'web-ios':
      return 'iOS 网页端';
    case 'web-android':
      return 'Android 网页端';
    case 'native':
      return '原生 App';
    default:
      return '网页手柄';
  }
}

function rttToneClass(rtt: number | null): string {
  if (rtt === null) return '';
  if (rtt < 10) return 'rtt-good';
  if (rtt < 25) return 'rtt-mid';
  return 'rtt-slow';
}

export function SlotCard({ slot, locked, onSwap, onKick, onTestRumble, onOpenQr }: SlotCardProps) {
  const theme = SLOT_THEMES[slot.slot];
  const isConnected = slot.state === 'connected';
  const isReconnecting = slot.state === 'reconnecting';
  const isOccupied = isConnected || isReconnecting;

  return (
    <article
      className={`slot-card ${isConnected ? 'is-connected' : isReconnecting ? 'is-reconnecting' : 'is-empty'}`}
      style={{ '--slot-color': theme.color } as CSSProperties}
    >
      <div className="slot-header">
        <span className="slot-badge">{theme.label}</span>
        <span className="slot-state">
          {isConnected ? '已连接' : isReconnecting
            ? `保号中 ${slot.graceRemainingSec ?? 0}s`
            : locked ? '已锁定' : '等待加入'}
        </span>
      </div>

      {isOccupied ? (
        <>
          <div className="slot-player-meta">
            <strong className="slot-nickname">{slot.nickname ?? `Player ${slot.slot + 1}`}</strong>
            <span className="slot-client">
              <Smartphone size={12} />
              {clientTypeLabel(slot.clientType)}
            </span>
            {isConnected && (
              <span className={`rtt-pill ${rttToneClass(slot.rttMs)}`}>
                <Wifi size={12} />
                {slot.rttMs !== null ? `${slot.rttMs.toFixed(1)} ms` : '测速中'}
              </span>
            )}
          </div>
          <GamepadVisualizer
            input={slot.input}
            rumble={slot.rumble}
            accentColor={theme.color}
            active={isConnected}
          />
          <div className="slot-actions">
            <label className="swap-control" title="交换玩家槽位">
              <ArrowLeftRight size={13} />
              <span>换位</span>
              <select
                value={slot.slot}
                onChange={(e) => onSwap(slot.slot, Number(e.target.value))}
                aria-label={`${theme.label} 交换槽位`}
              >
                {SLOT_THEMES.map((t) => (
                  <option key={t.slot} value={t.slot}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="slot-action-btns">
              <button
                className="chip-btn"
                onClick={() => onTestRumble(slot.slot)}
                disabled={!isConnected}
                title="发送测试震动脉冲"
              >
                <Vibrate size={13} />
                测震
              </button>
              <button
                className="chip-btn chip-btn-danger"
                onClick={() => onKick(slot.slot)}
                title="踢出该设备并释放槽位"
              >
                <LogOut size={13} />
                踢出
              </button>
            </div>
          </div>
        </>
      ) : (
        <button type="button" className="slot-empty-body" onClick={onOpenQr} disabled={locked}>
          <span className="sprite-stage">
            <PixelPad />
          </span>
          <span className="empty-title">
            {locked ? <Lock size={15} /> : <Plus size={17} />}
            {locked ? '房间已锁定' : '连接手柄'}
          </span>
        </button>
      )}
    </article>
  );
}
