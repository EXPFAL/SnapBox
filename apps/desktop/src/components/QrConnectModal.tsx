import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type { NetworkInterfaceInfo } from '../types';
import { Modal } from './Modal';

interface QrConnectModalProps {
  open: boolean;
  onClose: () => void;
  interfaces: NetworkInterfaceInfo[];
  selectedIp: string;
  serverPort: number;
  bindError: string | null;
  isTauri: boolean;
  locked: boolean;
  onRefreshInterfaces: () => void;
  onSelectIp: (ip: string) => void;
  onChangePort: (port: number) => Promise<void>;
}

export function QrConnectModal({
  open,
  onClose,
  interfaces,
  selectedIp,
  serverPort,
  bindError,
  isTauri,
  locked,
  onRefreshInterfaces,
  onSelectIp,
  onChangePort,
}: QrConnectModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>('');
  const [copied, setCopied] = useState(false);
  const [portInput, setPortInput] = useState(String(serverPort));
  const [portBusy, setPortBusy] = useState(false);
  const [portError, setPortError] = useState<string | null>(null);

  const connectUrl = `http://${selectedIp}:${serverPort}/`;

  useEffect(() => {
    setPortInput(String(serverPort));
  }, [serverPort]);

  useEffect(() => {
    if (!open) return;
    setQrDataUrl('');
    let active = true;
    QRCode.toDataURL(connectUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#0d1117', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [open, connectUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(connectUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      document.querySelector<HTMLInputElement>('#snapbox-url')?.select();
    }
  };

  const handleApplyPort = async () => {
    const parsed = Number.parseInt(portInput, 10);
    if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65535) {
      setPortError('请输入 1024 ~ 65535 之间的端口');
      return;
    }
    setPortBusy(true);
    setPortError(null);
    try {
      await onChangePort(parsed);
    } catch (err) {
      setPortError(String(err));
    } finally {
      setPortBusy(false);
    }
  };

  return (
    <Modal title="扫码加入房间" onClose={onClose}>
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2>扫码加入 SnapBox</h2>
            <p>{locked ? '房间已锁定，仅保号设备可以重连。' : '将手机和电脑连到同一局域网，用手机相机扫码。'}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="关闭弹窗">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="qr-snap-card">
            <span className="qr-corner qr-tl" />
            <span className="qr-corner qr-tr" />
            <span className="qr-corner qr-bl" />
            <span className="qr-corner qr-br" />
            <div className="qr-frame">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt={`扫码打开 ${connectUrl}`} width={220} height={220} />
              ) : (
                <div className="qr-placeholder">{qrDataUrl === null ? '生成失败，请使用连接地址' : '正在生成二维码…'}</div>
              )}
            </div>
            <span className="qr-caption">{isTauri ? 'iOS Safari · Android Chrome' : '预览码 · 仅限本机'}</span>
          </div>

          <div className="modal-controls">
            <div className="field-group">
              <label htmlFor="snapbox-url">局域网连接地址</label>
              <div className="copy-row">
                <input id="snapbox-url" readOnly value={connectUrl} />
                <button className="btn btn-secondary" onClick={handleCopy}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? '已复制' : '复制'}
                </button>
              </div>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="snapbox-nic">选择局域网网卡</label>
                <button
                  className="text-btn"
                  disabled={!isTauri}
                  onClick={onRefreshInterfaces}
                  type="button"
                >
                  <RefreshCw size={13} />
                  刷新
                </button>
              </div>
              <select
                id="snapbox-nic"
                disabled={!isTauri}
                value={selectedIp}
                onChange={(e) => onSelectIp(e.target.value)}
              >
                {interfaces.length === 0 && (
                  <option value={selectedIp}>{selectedIp}（未检测到其他局域网网卡）</option>
                )}
                {interfaces.map((iface) => (
                  <option key={iface.ip} value={iface.ip}>
                    {iface.name} — {iface.ip}
                    {iface.isPreferred ? '（推荐）' : iface.isVirtual ? '（虚拟网卡）' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="snapbox-port">监听端口</label>
              <div className="copy-row">
                <input
                  id="snapbox-port"
                  disabled={!isTauri}
                  type="number"
                  min={1024}
                  max={65535}
                  value={portInput}
                  onChange={(e) => setPortInput(e.target.value)}
                />
                <button
                  className="btn btn-secondary"
                  disabled={!isTauri || portBusy}
                  onClick={handleApplyPort}
                >
                  {portBusy ? '切换中...' : '应用'}
                </button>
              </div>
              {(portError || bindError) && (
                <span className="field-error">{portError ?? bindError}</span>
              )}
            </div>

            <div className="firewall-tip">
              <ShieldAlert size={16} />
              <span>
                {isTauri
                  ? `无法连接？请在环境设置中允许 SnapBox 通过专用网络防火墙（TCP ${serverPort}）。`
                  : '网页预览未启动局域网服务。请打开 SnapBox 桌面应用，扫描其中的二维码连接手机。'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
