import { SLOT_THEMES } from '@snapbox/protocol';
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
        <span className="hud-slot">
          <span className="hud-led-dots" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className={session.slot === i ? 'is-lit' : ''} />
            ))}
          </span>
          {session.slot !== null ? theme.label : '--'}
        </span>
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
          {activeLabel}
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
        <button type="button" className="hud-btn" onClick={onOpenSettings}>
          设置
        </button>
        <button
          type="button"
          className={`hud-btn ${editing ? 'is-active' : ''}`}
          onClick={onToggleEdit}
        >
          {editing ? '完成' : '布局'}
        </button>
        <button
          type="button"
          className="hud-btn"
          onClick={() => connection.manualReconnect()}
        >
          重连
        </button>
        <button type="button" className="hud-btn" onClick={handleFullscreen}>
          全屏
        </button>
      </div>
    </header>
  );
}
