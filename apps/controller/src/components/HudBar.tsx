import { SLOT_THEMES } from '@snapbox/protocol';
import { Check, ChevronDown, LayoutGrid, Maximize, RefreshCw, Settings } from 'lucide-react';
import type { ControllerSessionState, SnapBoxConnection } from '../connection';

interface HudBarProps {
  connection: SnapBoxConnection;
  session: ControllerSessionState;
  nickname: string;
  activeLabel: string;
  editing: boolean;
  onNicknameChange: (next: string) => void;
  onOpenSettings: () => void;
  onToggleEdit: () => void;
}

export function HudBar({
  connection,
  session,
  nickname,
  activeLabel,
  editing,
  onNicknameChange,
  onOpenSettings,
  onToggleEdit,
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
        <img src="./snapbox.svg" alt="SnapBox" width="28" height="28" />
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
          className="preset-pill preset-pill-btn"
          onClick={onOpenSettings}
          title="切换布局或引擎"
        >
          <span>{activeLabel}</span>
          <ChevronDown size={14} />
        </button>
      </div>

      <div className="hud-center">
        <span className={`conn-dot phase-${session.phase}`} />
        <span className="conn-text">
          {session.phase === 'connected'
            ? `${session.rttMs !== null ? `${session.rttMs.toFixed(0)}ms` : '已连接'}${session.previewMode ? ' · 预览' : ''}`
            : session.phase === 'reconnecting'
              ? '重连中...'
              : session.phase === 'error'
                ? '已断开'
                : '连接中...'}
        </span>
      </div>

      <div className="hud-right">
        <button type="button" className="hud-btn" onClick={onOpenSettings} aria-label="设置">
          <Settings size={16} />
          <span>设置</span>
        </button>
        <button
          type="button"
          className={`hud-btn ${editing ? 'is-active' : ''}`}
          onClick={onToggleEdit}
          aria-label={editing ? '完成' : '布局'}
        >
          {editing ? <Check size={16} /> : <LayoutGrid size={16} />}
          <span>{editing ? '完成' : '布局'}</span>
        </button>
        <button
          type="button"
          className="hud-btn"
          onClick={() => connection.manualReconnect()}
          aria-label="重连"
        >
          <RefreshCw size={16} />
          <span>重连</span>
        </button>
        <button type="button" className="hud-btn" onClick={handleFullscreen} aria-label="全屏">
          <Maximize size={16} />
          <span>全屏</span>
        </button>
      </div>
    </header>
  );
}
