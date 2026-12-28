import { useEffect, useState, type CSSProperties } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Cpu, Gamepad2, Radio, ShieldCheck } from 'lucide-react';
import {
  DEFAULT_GRACE_PERIOD_MS,
  INPUT_FRAME_BYTE_LENGTH,
  PROTOCOL_VERSION,
  RUMBLE_FRAME_BYTE_LENGTH,
  SLOT_THEMES,
} from '@snapbox/protocol';

interface AppInfo {
  name: string;
  version: string;
  protocol_version: number;
}

export function App() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [runtimeMode, setRuntimeMode] = useState<'checking' | 'tauri' | 'browser'>('checking');

  useEffect(() => {
    let active = true;
    invoke<AppInfo>('get_app_info')
      .then((info) => {
        if (!active) return;
        setAppInfo(info);
        setRuntimeMode('tauri');
      })
      .catch(() => {
        if (!active) return;
        setRuntimeMode('browser');
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <Gamepad2 size={24} />
          </div>
          <div>
            <h1>{appInfo?.name ?? 'SnapBox'}</h1>
            <p>低延迟本地多人虚拟 Xbox 手柄控制台</p>
          </div>
        </div>

        <div className="status-pills">
          <span className="pill pill-accent">
            <ShieldCheck size={14} />
            Protocol v{appInfo?.protocol_version ?? PROTOCOL_VERSION}
          </span>
          <span className="pill">
            <Cpu size={14} />
            {runtimeMode === 'tauri'
              ? `Tauri v${appInfo?.version ?? '0.1.0'}`
              : runtimeMode === 'browser'
                ? 'Web 预览环境'
                : '检测运行环境中...'}
          </span>
          <span className="pill">
            <Radio size={14} />
            阶段一骨架已就绪
          </span>
        </div>
      </header>

      <section className="slots-grid" aria-label="玩家槽位概览">
        {SLOT_THEMES.map((theme) => (
          <article
            key={theme.slot}
            className="slot-card"
            style={{ '--slot-color': theme.color } as CSSProperties}
          >
            <div className="slot-header">
              <div className="slot-badge">
                <span className="slot-dot" />
                <span>{theme.label}</span>
              </div>
              <span className="slot-state">等待连接</span>
            </div>
            <div className="slot-body">
              <span>将在阶段二接入扫码入房与实时手柄透视</span>
              <Gamepad2 size={20} opacity={0.45} />
            </div>
          </article>
        ))}
      </section>

      <footer className="footer-panel">
        <div className="footer-meta">
          <span>二进制输入帧：{INPUT_FRAME_BYTE_LENGTH} B</span>
          <span>·</span>
          <span>震动回传帧：{RUMBLE_FRAME_BYTE_LENGTH} B</span>
          <span>·</span>
          <span>断线保号：{DEFAULT_GRACE_PERIOD_MS / 1000}s</span>
        </div>
        <span>下一步：阶段二局域网服务与 ViGEmBus 闭环</span>
      </footer>
    </main>
  );
}
