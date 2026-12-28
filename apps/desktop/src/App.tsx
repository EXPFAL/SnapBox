import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  AlertTriangle,
  CheckCircle2,
  Gamepad2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  DEFAULT_GRACE_PERIOD_MS,
  PROTOCOL_VERSION,
} from '@snapbox/protocol';
import { QrConnectModal } from './components/QrConnectModal';
import { SlotCard } from './components/SlotCard';
import type { NetworkInterfaceInfo, RoomSnapshot } from './types';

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

export function App() {
  const [snapshot, setSnapshot] = useState<RoomSnapshot>(() => createFallbackSnapshot());
  const [interfaces, setInterfaces] = useState<NetworkInterfaceInfo[]>([]);
  const [qrOpen, setQrOpen] = useState(false);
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
  }, [refreshInterfaces]);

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
    } finally {
      setReconnectingDriver(false);
    }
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

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <Gamepad2 size={24} />
          </div>
          <div>
            <h1>SnapBox</h1>
            <p>
              局域网地址：<strong>{connectUrl}</strong> · 已连接 {connectedCount}/4
            </p>
          </div>
        </div>

        <div className="header-actions">
          <span className="pill pill-accent" title="开放协议版本">
            <ShieldCheck size={14} />
            v{snapshot.protocolVersion}
          </span>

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
        </div>
      ) : (
        <div className="driver-banner is-preview">
          <div className="driver-banner-info">
            <AlertTriangle size={16} />
            <span>
              当前为<strong>预览模式</strong>（{snapshot.driverStatus.reason}）。UI 仍完整响应手机输入，如需游戏识别手柄，请启动或安装 ViGEmBus 驱动后重试。
            </span>
          </div>
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleReconnectDriver}
            disabled={!isTauri || reconnectingDriver}
          >
            <RefreshCw size={13} className={reconnectingDriver ? 'spin' : undefined} />
            {reconnectingDriver ? '检测中...' : '重试连接驱动'}
          </button>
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
          />
        ))}
      </section>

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
    </main>
  );
}
