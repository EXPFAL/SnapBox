import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type { NetworkInterfaceInfo } from '../types';

interface QrConnectModalProps {
  open: boolean;
  onClose: () => void;
  interfaces: NetworkInterfaceInfo[];
  selectedIp: string;
  serverPort: number;
  bindError: string | null;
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
  onRefreshInterfaces,
  onSelectIp,
  onChangePort,
}: QrConnectModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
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
        if (active) setQrDataUrl('');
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
      // Clipboard may be unavailable in non-secure web preview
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
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="扫码加入房间">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2>扫码加入 SnapBox</h2>
            <p>手机连接同一局域网 Wi-Fi，用相机或浏览器扫码即玩</p>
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
                <div className="qr-placeholder">正在生成二维码...</div>
              )}
            </div>
            <span className="qr-caption">对准扫码 · 秒变 Xbox 手柄</span>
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
                  onClick={onRefreshInterfaces}
                  type="button"
                >
                  <RefreshCw size={13} />
                  刷新
                </button>
              </div>
              <select
                id="snapbox-nic"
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
                  type="number"
                  min={1024}
                  max={65535}
                  value={portInput}
                  onChange={(e) => setPortInput(e.target.value)}
                />
                <button
                  className="btn btn-secondary"
                  disabled={portBusy}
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
                如果手机打不开页面，请在 Windows 防火墙允许 SnapBox 通过「专用网络」，或放行 TCP 端口{' '}
                <strong>{serverPort}</strong>。
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
