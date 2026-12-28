import { SLOT_THEMES } from '@snapbox/protocol';
import { ChevronDown, Gamepad2, LayoutGrid, Maximize, SlidersHorizontal } from 'lucide-react';
import type { ControllerSessionState, SnapBoxConnection } from '../connection';

interface HudBarProps {
  connection: SnapBoxConnection;
  session: ControllerSessionState;
  nickname: string;
  activeLabel: string;
  editing: boolean;
  onNicknameChange: (next: string) => void;
  onOpenGamePicker: () => void;
  onOpenFeelSettings: () => void;
  onEnterEditMode: () => void;
}

export function HudBar({
  connection,
  session,
  nickname,
  activeLabel,
  editing,
  onNicknameChange,
  onOpenGamePicker,
  onOpenFeelSettings,
  onEnterEditMode,
}: HudBarProps) {
  const theme = session.slot !== null ? SLOT_THEMES[session.slot] : SLOT_THEMES[0];

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <header className="hud-bar">
      <div className="hud-left">
        <img src="./snapbox.svg" alt="SnapBox" width="24" height="24" className="hud-logo" />
        {session.slot !== null && (
          <span className="hud-slot">
            <span className="hud-led-dots" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <i key={i} className={session.slot === i ? 'is-lit' : ''} />
              ))}
            </span>
            {theme.label}
          </span>
        )}
        <input
          className="hud-nickname"
          value={nickname}
          maxLength={24}
          aria-label="玩家昵称"
          onChange={(e) => {
            onNicknameChange(e.target.value);
            connection.setNickname(e.target.value);
          }}
        />
        <button
          type="button"
          className="preset-pill preset-pill-btn game-picker-pill"
          onClick={onOpenGamePicker}
          aria-label="切换游戏或方案"
          title="点击切换游戏或手柄模式"
        >
          <Gamepad2 size={14} />
          <span>{activeLabel}</span>
          <ChevronDown size={13} />
        </button>
      </div>

      <div className="hud-center">
        <span className={`conn-dot phase-${session.phase}`} />
        <span className="conn-text">
          {session.phase === 'connected'
            ? `${session.rttMs !== null ? `${session.rttMs.toFixed(0)}ms` : '已连'}${session.previewMode ? '·预览' : ''}`
            : session.phase === 'reconnecting'
              ? '重连中'
              : session.phase === 'error'
                ? '已断开'
                : '连接中'}
        </span>
      </div>

      <div className="hud-right">
        <button
          type="button"
          className="hud-btn"
          onClick={onOpenFeelSettings}
          aria-label="手感"
        >
          <SlidersHorizontal size={15} />
          <span>手感</span>
        </button>
        <button
          type="button"
          className={`hud-btn ${editing ? 'is-active' : ''}`}
          onClick={onEnterEditMode}
          aria-label="改键"
        >
          <LayoutGrid size={15} />
          <span>改键</span>
        </button>
        <button
          type="button"
          className="hud-btn"
          onClick={handleFullscreen}
          aria-label="全屏"
        >
          <Maximize size={15} />
          <span>全屏</span>
        </button>
      </div>
    </header>
  );
}
