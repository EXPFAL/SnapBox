import type { CSSProperties } from 'react';
import {
  INPUT_FRAME_BYTE_LENGTH,
  PROTOCOL_VERSION,
  RUMBLE_FRAME_BYTE_LENGTH,
  SLOT_THEMES,
} from '@snapbox/protocol';

export function App() {
  return (
    <main className="controller-shell">
      <section className="controller-card" aria-label="SnapBox 手机手柄端">
        <span className="badge">SnapBox Protocol v{PROTOCOL_VERSION}</span>
        <h1>SnapBox 手柄端</h1>
        <p>
          网页手柄骨架已就绪（输入帧 {INPUT_FRAME_BYTE_LENGTH}B / 震动帧{' '}
          {RUMBLE_FRAME_BYTE_LENGTH}B）。阶段二将接入 WebSocket 局域网联机，阶段三完善多点触控与自定义布局。
        </p>
        <div className="slot-chips">
          {SLOT_THEMES.map((theme) => (
            <span
              key={theme.slot}
              className="slot-chip"
              style={{ '--chip-color': theme.color } as CSSProperties}
            >
              {theme.label}
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
