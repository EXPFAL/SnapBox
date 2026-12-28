import { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Play,
  RefreshCw,
  Shield,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { DriverStatus, SystemDiagnostics } from '../types';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
  diagnostics: SystemDiagnostics;
  driverStatus: DriverStatus;
  serverPort: number;
  isTauri: boolean;
  onRefresh: () => Promise<void>;
  onStartVigem: () => Promise<void>;
  onReconnectVigem: () => Promise<void>;
  onOpenDownload: () => Promise<void>;
  onConfigureFirewall: () => Promise<void>;
  onToggleMinimizeToTray: (enabled: boolean) => Promise<void>;
  onOpenJoyCpl: () => Promise<void>;
}

function serviceLabel(state: SystemDiagnostics['vigemServiceState']): string {
  switch (state) {
    case 'running':
      return '服务运行中';
    case 'stopped':
      return '已安装 · 未启动';
    case 'notInstalled':
      return '未检测到驱动';
    default:
      return '状态未知';
  }
}

export function SetupGuideModal({
  open,
  onClose,
  diagnostics,
  driverStatus,
  serverPort,
  isTauri,
  onRefresh,
  onStartVigem,
  onReconnectVigem,
  onOpenDownload,
  onConfigureFirewall,
  onToggleMinimizeToTray,
  onOpenJoyCpl,
}: SetupGuideModalProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  if (!open) return null;

  const runAction = async (key: string, fn: () => Promise<void>, okText?: string) => {
    setBusyAction(key);
    setMessage(null);
    try {
      await fn();
      if (okText) setMessage({ kind: 'ok', text: okText });
    } catch (err) {
      setMessage({ kind: 'err', text: String(err) });
    } finally {
      setBusyAction(null);
    }
  };

  const driverReady = driverStatus.mode === 'connected';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="环境检测与系统设置">
      <div className="modal-card setup-modal">
        <div className="modal-header">
          <div>
            <h2>环境检测与系统设置</h2>
            <p>快速配置 ViGEmBus 驱动、Windows 防火墙与系统托盘行为</p>
          </div>
          <div className="modal-header-actions">
            <button
              className="icon-btn"
              onClick={() => void runAction('refresh', onRefresh, '已刷新环境状态')}
              disabled={!isTauri || busyAction !== null}
              title="刷新检测结果"
              aria-label="刷新"
            >
              <RefreshCw size={15} className={busyAction === 'refresh' ? 'spin' : undefined} />
            </button>
            <button className="icon-btn" onClick={onClose} aria-label="关闭弹窗">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="setup-sections">
          {/* ViGEmBus */}
          <section className="setup-card">
            <div className="setup-card-head">
              <div className="setup-card-title">
                <Cpu size={16} />
                <strong>ViGEmBus 虚拟手柄驱动</strong>
              </div>
              <span className={`status-badge ${driverReady ? 'ok' : 'warn'}`}>
                {driverReady ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {driverReady ? '已连接' : serviceLabel(diagnostics.vigemServiceState)}
              </span>
            </div>
            <p className="setup-desc">
              {driverReady
                ? '虚拟 Xbox 360 驱动正常工作，游戏可直接识别 1P~4P 手柄与震动。'
                : diagnostics.vigemServiceState === 'stopped'
                  ? '系统已安装 ViGEmBus 驱动服务但当前处于停止状态，点击下方按钮一键管理员启动。'
                  : '未检测到 ViGEmBus 驱动。无驱动时仍可在预览模式测试扫码与触控手感。'}
            </p>
            <div className="setup-actions">
              {diagnostics.vigemServiceState === 'stopped' && (
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!isTauri || busyAction !== null}
                  onClick={() =>
                    void runAction('start-vigem', onStartVigem, '已请求启动 ViGEmBus 并重试连接')
                  }
                >
                  <Play size={13} />
                  {busyAction === 'start-vigem' ? '启动中...' : '一键启动驱动（管理员）'}
                </button>
              )}
              {diagnostics.vigemServiceState === 'notInstalled' && (
                <button
                  className="btn btn-primary btn-sm"
                  disabled={!isTauri || busyAction !== null}
                  onClick={() => void runAction('dl-vigem', onOpenDownload)}
                >
                  <Download size={13} />
                  前往下载 ViGEmBus
                </button>
              )}
              <button
                className="btn btn-secondary btn-sm"
                disabled={!isTauri || busyAction !== null}
                onClick={() =>
                  void runAction('reconnect', onReconnectVigem, '已完成驱动重新检测')
                }
              >
                <RefreshCw size={13} />
                重试连接
              </button>
              <button
                className="btn btn-secondary btn-sm"
                disabled={!isTauri || busyAction !== null}
                onClick={() => void runAction('joy', onOpenJoyCpl)}
              >
                <ExternalLink size={13} />
                打开 joy.cpl 测试
              </button>
            </div>
          </section>

          {/* Firewall */}
          <section className="setup-card">
            <div className="setup-card-head">
              <div className="setup-card-title">
                <Shield size={16} />
                <strong>Windows 防火墙局域网放行</strong>
              </div>
              <span className={`status-badge ${diagnostics.firewallRuleInstalled ? 'ok' : 'warn'}`}>
                {diagnostics.firewallRuleInstalled ? (
                  <CheckCircle2 size={12} />
                ) : (
                  <ShieldAlert size={12} />
                )}
                {diagnostics.firewallRuleInstalled ? '已放行' : '未配置规则'}
              </span>
            </div>
            <p className="setup-desc">
              若手机与电脑处于同一 Wi-Fi 但扫码无法打开页面，请一键放行 TCP 端口{' '}
              <strong>{serverPort}</strong>（仅限「专用网络」）。
            </p>
            <div className="setup-actions">
              <button
                className="btn btn-secondary btn-sm"
                disabled={!isTauri || busyAction !== null}
                onClick={() =>
                  void runAction(
                    'fw',
                    onConfigureFirewall,
                    `已配置防火墙放行 TCP ${serverPort}（专用网络）`,
                  )
                }
              >
                <Shield size={13} />
                {busyAction === 'fw'
                  ? '配置中...'
                  : `一键放行 TCP ${serverPort}（管理员）`}
              </button>
            </div>
          </section>

          {/* Tray */}
          <section className="setup-card">
            <label className="setup-toggle">
              <div>
                <strong>关闭窗口时最小化到系统托盘</strong>
                <p className="setup-desc">
                  开启后点击右上角关闭按钮会保留后台服务与手柄连接，可通过右下角托盘菜单退出。
                </p>
              </div>
              <label className="ui-switch">
                <input
                  type="checkbox"
                  checked={diagnostics.minimizeToTray}
                  disabled={!isTauri}
                  onChange={(e) =>
                    void runAction('tray', () => onToggleMinimizeToTray(e.target.checked))
                  }
                />
                <span className="ui-switch-track">
                  <span className="ui-switch-thumb" />
                </span>
              </label>
            </label>
          </section>

          {message && (
            <div className={`setup-feedback ${message.kind === 'ok' ? 'is-ok' : 'is-err'}`}>
              {message.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
