import { useState } from 'react';
import {
  encodeSharePayload,
  exportProfileToJson,
  extractSharePayloadFromInput,
  type MobileHudProfile,
} from '../mobileLayouts';

interface ProfileManagerModalProps {
  open: boolean;
  profiles: MobileHudProfile[];
  activeProfileId: string;
  onClose: () => void;
  onSelect: (profileId: string) => void;
  onCreateBlank: () => void;
  onDuplicate: (source: MobileHudProfile) => void;
  onRename: (profileId: string, newName: string) => void;
  onDelete: (profileId: string) => void;
  onResetBuiltin: (profileId: string) => void;
  onImport: (profile: MobileHudProfile) => void;
}

export function ProfileManagerModal({
  open,
  profiles,
  activeProfileId,
  onClose,
  onSelect,
  onCreateBlank,
  onDuplicate,
  onRename,
  onDelete,
  onResetBuiltin,
  onImport,
}: ProfileManagerModalProps) {
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  if (!open) return null;

  const active = profiles.find((p) => p.id === activeProfileId) ?? profiles[0];

  const copyText = async (text: string, okMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ kind: 'ok', text: okMsg });
    } catch {
      setImportText(text);
      setFeedback({ kind: 'ok', text: '无法自动复制，已填入下方文本框供手动复制' });
    }
  };

  const handleCopyJson = () => {
    if (!active) return;
    void copyText(exportProfileToJson(active), `已复制「${active.name}」的 JSON 配置`);
  };

  const handleCopyShareLink = () => {
    if (!active) return;
    const payload = encodeSharePayload(active);
    const url = `${window.location.origin}${window.location.pathname}?profile=${payload}`;
    void copyText(url, `已复制「${active.name}」的分享链接`);
  };

  const handleImport = () => {
    try {
      const imported = extractSharePayloadFromInput(importText);
      onImport(imported);
      setImportText('');
      setFeedback({ kind: 'ok', text: `已导入并启用「${imported.name}」` });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="布局方案管理">
      <div className="drawer-panel profile-modal">
        <div className="drawer-header">
          <h2>布局方案管理与分享</h2>
          <button type="button" className="hud-btn" onClick={onClose}>
            完成
          </button>
        </div>

        <div className="drawer-scroll">
          <div className="profile-top-actions">
            <button type="button" className="hud-btn is-active" onClick={onCreateBlank}>
              + 新建空白方案
            </button>
            {active && (
              <button type="button" className="hud-btn" onClick={() => onDuplicate(active)}>
                从当前另存副本
              </button>
            )}
          </div>

          <div className="profile-list">
            {profiles.map((p) => {
              const isSelected = p.id === activeProfileId;
              const isRenaming = editingNameId === p.id;
              return (
                <div
                  key={p.id}
                  className={`profile-item ${isSelected ? 'is-selected' : ''}`}
                >
                  <div className="profile-item-main" onClick={() => onSelect(p.id)}>
                    {isRenaming ? (
                      <div className="rename-row" onClick={(e) => e.stopPropagation()}>
                        <input
                          value={draftName}
                          maxLength={20}
                          autoFocus
                          onChange={(e) => setDraftName(e.target.value)}
                        />
                        <button
                          type="button"
                          className="hud-btn is-active"
                          onClick={() => {
                            if (draftName.trim()) onRename(p.id, draftName.trim());
                            setEditingNameId(null);
                          }}
                        >
                          保存
                        </button>
                      </div>
                    ) : (
                      <>
                        <strong>
                          {p.name}{' '}
                          <span className="profile-tag">
                            {p.isBuiltin ? '内置' : '自定义'}
                          </span>
                        </strong>
                        <small>{p.description}</small>
                      </>
                    )}
                  </div>

                  <div className="profile-item-actions">
                    {p.isBuiltin ? (
                      <button
                        type="button"
                        className="hud-btn"
                        onClick={() => {
                          onResetBuiltin(p.id);
                          setFeedback({ kind: 'ok', text: `已还原「${p.name}」默认布局` });
                        }}
                      >
                        还原
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="hud-btn"
                          onClick={() => {
                            setEditingNameId(p.id);
                            setDraftName(p.name);
                          }}
                        >
                          改名
                        </button>
                        <button
                          type="button"
                          className="hud-btn hud-btn-danger"
                          onClick={() => onDelete(p.id)}
                        >
                          删除
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="setting-block share-box">
            <span className="setting-title">导入 / 导出分享（微信发给聚会好友）</span>
            <div className="profile-top-actions">
              <button type="button" className="hud-btn" onClick={handleCopyJson}>
                复制 JSON
              </button>
              <button type="button" className="hud-btn" onClick={handleCopyShareLink}>
                复制分享链接
              </button>
            </div>
            <textarea
              className="share-textarea"
              rows={3}
              placeholder="在此粘贴好友发来的布局 JSON 或 ?profile=... 分享链接"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            <button type="button" className="btn-accent-full" onClick={handleImport}>
              导入并启用方案
            </button>
          </div>

          {feedback && (
            <div className={`share-feedback ${feedback.kind === 'ok' ? 'is-ok' : 'is-err'}`}>
              {feedback.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
