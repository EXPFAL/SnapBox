import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Lock,
  Play,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { DEFAULT_GRACE_PERIOD_MS, PROTOCOL_VERSION, SLOT_THEMES } from '@snapbox/protocol';
import { BrandMark } from './components/BrandMark';
import { QrConnectModal } from './components/QrConnectModal';
import { SetupGuideModal } from './components/SetupGuideModal';
import { SlotCard } from './components/SlotCard';
import type { NetworkInterfaceInfo, RoomSnapshot, SystemDiagnostics } from './types';

function createFallbackSnapshot(): RoomSnapshot {
  return {
    protocolVersion: PROTOCOL_VERSION,
    serverVersion: '0.1.0',
    serverPort: 9380,
    selectedIp: '127.0.0.1',
    bindError: null,
    roomLocked: false,
    driverStatus: { mode: 'previewMode', reason: 'Web 预览模式（未运行在 Tauri 壳内）' },
    gracePeriodMs: DEFAULT_GRACE_PERIOD_MS,
    slots: [0, 1, 2, 3].map((slot) => ({
      slot: slot as 0 | 1 | 2 | 3,
      state: 'empty',
      nickname: null,
      clientType: null,
      rttMs: null,
      graceRemainingSec: null,
      input: { seq: 0, buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0, flags: 0 },
      rumble: { largeMotor: 0, smallMotor: 0, led: slot },
    })),
  };
}

const DEFAULT_DIAGNOSTICS: SystemDiagnostics = {
  vigemServiceState: 'unknown',
  firewallRuleInstalled: false,
  minimizeToTray: true,
};

export function App() {
  const [snapshot, setSnapshot] = useState<RoomSnapshot>(() => createFallbackSnapshot());
  const [diagnostics, setDiagnostics] = useState<SystemDiagnostics>(DEFAULT_DIAGNOSTICS);
  const [interfaces, setInterfaces] = useState<NetworkInterfaceInfo[]>([]);
  const [qrOpen, setQrOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [isTauri, setIsTauri] = useState(true);
  const [reconnectingDriver, setReconnectingDriver] = useState(false);

  const refreshInterfaces = useCallback(async () => {
    try {
      const list = await invoke<NetworkInterfaceInfo[]>('list_network_interfaces');
      setInterfaces(list);
    } catch {
      setInterfaces([]);
    }
  }, []);

  const refreshDiagnostics = useCallback(async () => {
    try {
      const diag = await invoke<SystemDiagnostics>('get_system_diagnostics');
      setDiagnostics(diag);
    } catch {
      // ignore outside Tauri
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    invoke<RoomSnapshot>('get_room_snapshot')
      .then((snap) => {
        if (!active) return;
        setSnapshot(snap);
        setIsTauri(true);
      })
      .catch(() => {
        if (!active) return;
        setIsTauri(false);
      });

    void refreshInterfaces();
    void refreshDiagnostics();

    listen<RoomSnapshot>('snapbox://state', (event) => {
      if (active) setSnapshot(event.payload);
    })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch(() => {
        // Ignore when running outside Tauri
      });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [refreshInterfaces, refreshDiagnostics]);

  const handleToggleLock = async () => {
    if (!isTauri) return;
    const next = await invoke<RoomSnapshot>('set_room_locked', {
      locked: !snapshot.roomLocked,
    });
    setSnapshot(next);
  };

  const handleSwap = async (from: number, to: number) => {
    if (!isTauri || from === to) return;
    const next = await invoke<RoomSnapshot>('swap_slots', { slotA: from, slotB: to });
    setSnapshot(next);
  };

  const handleKick = async (slot: number) => {
    if (!isTauri) return;
    const next = await invoke<RoomSnapshot>('kick_slot', { slot });
    setSnapshot(next);
  };

  const handleTestRumble = async (slot: number) => {
    if (!isTauri) return;
    await invoke('test_rumble', { slot, largeMotor: 220, smallMotor: 140 });
  };

  const handleReconnectDriver = async () => {
    if (!isTauri) return;
    setReconnectingDriver(true);
    try {
      await invoke('reconnect_vigem');
      const snap = await invoke<RoomSnapshot>('get_room_snapshot');
      setSnapshot(snap);
      await refreshDiagnostics();
    } finally {
      setReconnectingDriver(false);
    }
  };

  const handleStartVigem = async () => {
    if (!isTauri) return;
    const next = await invoke<RoomSnapshot>('start_vigem_service');
    setSnapshot(next);
    await refreshDiagnostics();
  };

  const handleConfigureFirewall = async () => {
    if (!isTauri) return;
    const next = await invoke<SystemDiagnostics>('configure_firewall_rule');
    setDiagnostics(next);
  };

  const handleToggleMinimizeToTray = async (enabled: boolean) => {
    if (!isTauri) return;
    const next = await invoke<SystemDiagnostics>('set_minimize_to_tray', { enabled });
    setDiagnostics(next);
  };

  const handleOpenDownload = async () => {
    if (!isTauri) return;
    await invoke('open_vigem_download_page');
  };

  const handleOpenJoyCpl = async () => {
    if (!isTauri) return;
    await invoke('open_joy_cpl');
  };

  const handleSelectIp = async (ip: string) => {
    if (!isTauri) return;
    const next = await invoke<RoomSnapshot>('select_network_ip', { ip });
    setSnapshot(next);
  };

  const handleChangePort = async (port: number) => {
    if (!isTauri) return;
    const next = await invoke<RoomSnapshot>('set_server_port', { port });
    setSnapshot(next);
  };

  const connectedCount = snapshot.slots.filter((s) => s.state === 'connected').length;
  const connectUrl = `http://${snapshot.selectedIp}:${snapshot.serverPort}/`;
  const needsAttention =
    snapshot.driverStatus.mode !== 'connected' || !diagnostics.firewallRuleInstalled;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <BrandMark size={44} />
          <div>
            <div className="brand-title-row">
              <h1>SnapBox</h1>
              <div className="player-pips" title={`已连接 ${connectedCount}/4 位玩家`}>
                {SLOT_THEMES.map((t) => {
                  const s = snapshot.slots[t.slot];
                  const active = s?.state === 'connected';
                  const reconn = s?.state === 'reconnecting';
                  return (
                    <span
                      key={t.slot}
                      className={`pip ${active ? 'is-on' : reconn ? 'is-reconn' : ''}`}
                      style={{ '--pip-color': t.color } as React.CSSProperties}
                    />
                  );
                })}
                <span className="pip-count">{connectedCount}/4</span>
              </div>
            </div>
            <p className="brand-sub">
              <span>局域网地址</span>
              <code>{connectUrl}</code>
            </p>
          </div>
        </div>

        <div className="header-actions">
          <span className="pill pill-accent" title="开放协议版本">
            <ShieldCheck size={14} />
            v{snapshot.protocolVersion}
          </span>

          <button
            className="btn btn-secondary btn-with-dot"
            onClick={() => setSetupOpen(true)}
            title="驱动、防火墙与托盘设置"
          >
            <Settings size={15} />
            环境与设置
            {isTauri && needsAttention && <span className="attention-dot" />}
          </button>

          <button
            className={`btn ${snapshot.roomLocked ? 'btn-warn' : 'btn-secondary'}`}
            onClick={handleToggleLock}
            disabled={!isTauri}
            title="锁定后拒绝新设备入房，已保号设备仍可重连"
          >
            {snapshot.roomLocked ? <Lock size={15} /> : <Unlock size={15} />}
            {snapshot.roomLocked ? '已锁房' : '锁房'}
          </button>

          <button className="btn btn-primary" onClick={() => setQrOpen(true)}>
            <QrCode size={16} />
            扫码加入
          </button>
        </div>
      </header>

      {snapshot.driverStatus.mode === 'connected' ? (
        <div className="driver-banner is-ok">
          <div className="driver-banner-info">
            <CheckCircle2 size={16} />
            <span>ViGEmBus 虚拟手柄驱动已就绪，手机输入将实时映射为 Xbox 360 手柄。</span>
          </div>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => void handleOpenJoyCpl()}
            disabled={!isTauri}
          >
            <ExternalLink size={13} />
            打开 joy.cpl
          </button>
        </div>
      ) : (
        <div className="driver-banner is-preview">
          <div className="driver-banner-info">
            <AlertTriangle size={16} />
            <span>
              当前为<strong>预览模式</strong>（{snapshot.driverStatus.reason}）。UI 仍完整响应手机输入。
            </span>
          </div>
          <div className="driver-banner-actions">
            {diagnostics.vigemServiceState === 'stopped' && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => void handleStartVigem()}
                disabled={!isTauri}
              >
                <Play size={13} />
                一键启动驱动
              </button>
            )}
            {diagnostics.vigemServiceState === 'notInstalled' && (
              <button
                className="btn btn-primary btn-sm"
                onClick={() => void handleOpenDownload()}
                disabled={!isTauri}
              >
                <Download size={13} />
                下载驱动
              </button>
            )}
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setSetupOpen(true)}
            >
              环境向导
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => void handleReconnectDriver()}
              disabled={!isTauri || reconnectingDriver}
            >
              <RefreshCw size={13} className={reconnectingDriver ? 'spin' : undefined} />
              {reconnectingDriver ? '检测中...' : '重试'}
            </button>
          </div>
        </div>
      )}

      <section className="slots-grid" aria-label="1P 到 4P 玩家槽位">
        {snapshot.slots.map((slot) => (
          <SlotCard
            key={slot.slot}
            slot={slot}
            onSwap={handleSwap}
            onKick={handleKick}
            onTestRumble={handleTestRumble}
            onOpenQr={() => setQrOpen(true)}
          />
        ))}
      </section>

      <footer className="statusbar">
        <div className="statusbar-left">
          <span>SnapBox v{snapshot.serverVersion}</span>
          <span>·</span>
          <span>
            关闭窗口：{diagnostics.minimizeToTray ? '最小化到系统托盘' : '直接退出'}
          </span>
          <span>·</span>
          <span>
            防火墙：{diagnostics.firewallRuleInstalled ? '已放行专用网络' : '未配置'}
          </span>
        </div>
        <button
          className="text-btn"
          onClick={() => void handleOpenJoyCpl()}
          disabled={!isTauri}
        >
          <ExternalLink size={13} />
          Windows 手柄测试 (joy.cpl)
        </button>
      </footer>

      <QrConnectModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        interfaces={interfaces}
        selectedIp={snapshot.selectedIp}
        serverPort={snapshot.serverPort}
        bindError={snapshot.bindError}
        onRefreshInterfaces={refreshInterfaces}
        onSelectIp={handleSelectIp}
        onChangePort={handleChangePort}
      />

      <SetupGuideModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        diagnostics={diagnostics}
        driverStatus={snapshot.driverStatus}
        serverPort={snapshot.serverPort}
        isTauri={isTauri}
        onRefresh={refreshDiagnostics}
        onStartVigem={handleStartVigem}
        onReconnectVigem={handleReconnectDriver}
        onOpenDownload={handleOpenDownload}
        onConfigureFirewall={handleConfigureFirewall}
        onToggleMinimizeToTray={handleToggleMinimizeToTray}
        onOpenJoyCpl={handleOpenJoyCpl}
      />
    </main>
  );
}
