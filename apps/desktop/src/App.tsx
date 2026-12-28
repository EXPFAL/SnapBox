import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  ArrowUpRight, Check, Copy, Gamepad2, Lock, LockOpen,
  Monitor, QrCode, Settings, ShieldCheck, ShieldAlert, Wifi,
} from 'lucide-react';
import { DEFAULT_GRACE_PERIOD_MS, PROTOCOL_VERSION } from '@snapbox/protocol';
import { QrConnectModal } from './components/QrConnectModal';
import { SetupGuideModal } from './components/SetupGuideModal';
import { SlotCard } from './components/SlotCard';
import type { NetworkInterfaceInfo, RoomSnapshot, SystemDiagnostics } from './types';

function createFallbackSnapshot(): RoomSnapshot {
  return {
    protocolVersion: PROTOCOL_VERSION,
    serverVersion: '1.0.0',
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
  const [copied, setCopied] = useState(false);
  const [isTauri, setIsTauri] = useState(true);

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
    await invoke('reconnect_vigem');
    const snap = await invoke<RoomSnapshot>('get_room_snapshot');
    setSnapshot(snap);
    await refreshDiagnostics();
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
  const driverReady = snapshot.driverStatus.mode === 'connected';

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(connectUrl);
      setCopied(true);
    } catch {
      setQrOpen(true);
    }
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img src="/snapbox.svg" alt="" width="40" height="40" />
          SnapBox
        </div>
        <div className="header-actions">
          <button
            className={`driver-status ${driverReady ? 'ready' : ''}`}
            title={snapshot.driverStatus.mode === 'previewMode'
              ? snapshot.driverStatus.reason
              : 'ViGEmBus 已连接，游戏可识别虚拟手柄'}
            onClick={() => setSetupOpen(true)}
          >
            {driverReady ? '驱动已就绪' : '预览模式'}
          </button>
          <button
            className="btn btn-secondary settings-btn"
            onClick={() => setSetupOpen(true)}
            title="驱动、防火墙与托盘设置"
          >
            <Settings size={17} />
            环境设置
            {isTauri && needsAttention && <span className="attention-dot" />}
          </button>
        </div>
      </header>

      <section className="room" aria-label="局域网房间">
        <h1>本地游戏房</h1>
        <div className="room-address">
          <Wifi size={18} />
          <code>{connectUrl}</code>
          <button
            className="copy-address"
            onClick={copyAddress}
            title={copied ? '已复制' : '复制连接地址'}
            aria-label={copied ? '已复制' : '复制连接地址'}
          >
            {copied ? <Check size={16} /> : <Copy size={15} />}
          </button>
        </div>
        <div className="room-actions">
          <button className="btn btn-primary" onClick={() => setQrOpen(true)}>
            <QrCode size={19} />
            {snapshot.bindError ? '检查网络' : snapshot.roomLocked ? '连接设置' : '扫码加入'}
          </button>
          <button
            className={`btn ${snapshot.roomLocked ? 'btn-warn' : 'btn-secondary'}`}
            onClick={handleToggleLock}
            disabled={!isTauri}
            title={isTauri ? '锁定后仅允许保号设备重连' : '请在桌面应用中管理房间'}
          >
            {snapshot.roomLocked ? <LockOpen size={17} /> : <Lock size={17} />}
            {snapshot.roomLocked ? '解锁房间' : '锁定房间'}
          </button>
        </div>
      </section>

      <div className="section-title">
        <h2>玩家席位 <span>{connectedCount} / 4</span></h2>
        <button
          className="test-btn"
          onClick={() => void handleOpenJoyCpl()}
          disabled={!isTauri}
          title="打开 Windows 手柄测试 (joy.cpl)"
        >
          <Gamepad2 size={18} /> 手柄测试 <ArrowUpRight size={15} />
        </button>
      </div>
      <section className="slots-grid" aria-label="1P 到 4P 玩家槽位">
        {snapshot.slots.map((slot) => (
          <SlotCard
            key={slot.slot}
            slot={slot}
            locked={snapshot.roomLocked}
            onSwap={handleSwap}
            onKick={handleKick}
            onTestRumble={handleTestRumble}
            onOpenQr={() => setQrOpen(true)}
          />
        ))}
      </section>

      <footer className="statusbar">
        <button onClick={() => setSetupOpen(true)}>
          {isTauri && diagnostics.firewallRuleInstalled ? <ShieldCheck size={15} /> : <ShieldAlert size={15} />}
          防火墙{!isTauri ? '未检测' : diagnostics.firewallRuleInstalled ? '已放行' : '未配置'}
        </button>
        <button onClick={() => setSetupOpen(true)}>
          <Monitor size={15} />
          {diagnostics.minimizeToTray ? '关闭时最小化到托盘' : '关闭时退出程序'}
        </button>
        <span title={`SnapBox Protocol v${snapshot.protocolVersion}`}>SnapBox v{snapshot.serverVersion}</span>
      </footer>

      <QrConnectModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        interfaces={interfaces}
        selectedIp={snapshot.selectedIp}
        serverPort={snapshot.serverPort}
        bindError={snapshot.bindError}
        isTauri={isTauri}
        locked={snapshot.roomLocked}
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
