import { useState } from 'react';
import { BUILTIN_GAME_CATALOG } from '@snapbox/protocol';
import { PRESET_META, type LayoutPresetId } from '../layouts';
import {
  encodeSharePayload,
  exportProfileToJson,
  extractSharePayloadFromInput,
  type MobileHudProfile,
} from '../mobileLayouts';

interface GamePickerModalProps {
  open: boolean;
  activeSchemeId: string;
  classicPreset: LayoutPresetId;
  activeTouchProfile: MobileHudProfile;
  userProfiles: MobileHudProfile[];
  onClose: () => void;
  onSelectScheme: (schemeId: string) => void;
  onSelectClassicPreset: (preset: LayoutPresetId) => void;
  onCreateBlank: () => void;
  onDuplicate: (source: MobileHudProfile) => void;
  onRename: (profileId: string, newName: string) => void;
  onDelete: (profileId: string) => void;
  onResetBuiltin: (profileId: string) => void;
  onImport: (profile: MobileHudProfile) => void;
}

export function GamePickerModal({
  open,
  activeSchemeId,
  classicPreset,
  activeTouchProfile,
  userProfiles,
  onClose,
  onSelectScheme,
  onSelectClassicPreset,
  onCreateBlank,
  onDuplicate,
  onRename,
  onDelete,
  onResetBuiltin,
  onImport,
}: GamePickerModalProps) {
  const [tab, setTab] = useState<'modes' | 'custom'>('modes');
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  if (!open) return null;

  const isClassicActive = activeSchemeId === 'builtin:classic_xbox';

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
    void copyText(
      exportProfileToJson(activeTouchProfile),
      `已复制「${activeTouchProfile.name}」的 JSON 配置`,
    );
  };

  const handleCopyShareLink = () => {
    const payload = encodeSharePayload(activeTouchProfile);
    const url = `${window.location.origin}${window.location.pathname}?profile=${payload}`;
    void copyText(url, `已复制「${activeTouchProfile.name}」的分享链接`);
  };

  const handleImport = () => {
    try {
      const imported = extractSharePayloadFromInput(importText);
      onImport(imported);
      setImportText('');
      setFeedback({ kind: 'ok', text: `已导入并启用「${imported.name}」` });
      onClose();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="切换手柄模式"
      onClick={onClose}
    >
      <div className="drawer-panel game-picker-modal" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h2>切换手柄模式</h2>
          <button type="button" className="hud-btn" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="picker-tabs">
          <button
            type="button"
            className={tab === 'modes' ? 'is-selected' : ''}
            onClick={() => setTab('modes')}
          >
            手柄模式
          </button>
          <button
            type="button"
            className={tab === 'custom' ? 'is-selected' : ''}
            onClick={() => setTab('custom')}
          >
            自定义方案{userProfiles.length > 0 ? ` (${userProfiles.length})` : ''}
          </button>
        </div>

        <div className="drawer-scroll">
          {tab === 'modes' ? (
            <div className="setting-block">
              <span className="setting-title">全部使用标准 Xbox 键标，切换模式不会互换键位</span>
              <div className="preset-grid">
                {BUILTIN_GAME_CATALOG.map((m) => {
                  const selected = activeSchemeId === m.id;
                  return (
                    <div key={m.id} className={`game-card mode-card ${selected ? 'is-selected' : ''}`}>
                      <button
                        type="button"
                        className="mode-card-btn"
                        onClick={() => {
                          onSelectScheme(m.id);
                          onClose();
                        }}
                      >
                        <div className="game-card-top">
                          <strong>{m.name}</strong>
                          <span className="game-badge">{m.badge}</span>
                        </div>
                        <span className="game-card-sub">{m.subtitle}</span>
                      </button>
                      {m.mode === 'classic_xbox' && (
                        <div className="classic-sub-pills">
                          {PRESET_META.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              className={
                                isClassicActive && classicPreset === sub.id ? 'is-selected' : ''
                              }
                              onClick={() => {
                                onSelectClassicPreset(sub.id);
                                onSelectScheme('builtin:classic_xbox');
                                onClose();
                              }}
                            >
                              {sub.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <div className="profile-top-actions">
                <button
                  type="button"
                  className="hud-btn is-active"
                  onClick={() => {
                    onCreateBlank();
                    onClose();
                  }}
                >
                  + 新建空白方案
                </button>
                {!isClassicActive && (
                  <button
                    type="button"
                    className="hud-btn"
                    onClick={() => {
                      onDuplicate(activeTouchProfile);
                      setFeedback({
                        kind: 'ok',
                        text: `已复制「${activeTouchProfile.name}」为自定义方案`,
                      });
                    }}
                  >
                    从当前方案复制
                  </button>
                )}
                {!isClassicActive && activeTouchProfile.isBuiltin && (
                  <button
                    type="button"
                    className="hud-btn"
                    onClick={() => {
                      onResetBuiltin(activeTouchProfile.id);
                      setFeedback({
                        kind: 'ok',
                        text: `已还原「${activeTouchProfile.name}」为默认布局`,
                      });
                    }}
                  >
                    还原当前默认
                  </button>
                )}
              </div>

              <div className="profile-list">
                {userProfiles.length === 0 ? (
                  <p className="empty-hint">
                    还没有自定义方案。你可以点上方「从当前方案复制」或直接点击主界面「改键」保存个性化布局。
                  </p>
                ) : (
                  userProfiles.map((p) => {
                    const isSelected = p.id === activeSchemeId;
                    const isRenaming = editingNameId === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`profile-item ${isSelected ? 'is-selected' : ''}`}
                      >
                        <div
                          className="profile-item-main"
                          onClick={() => {
                            onSelectScheme(p.id);
                            onClose();
                          }}
                        >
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
                                {p.name} <span className="profile-tag">自定义</span>
                              </strong>
                              <small>{p.description || `${p.slots.length} 个按键槽位`}</small>
                            </>
                          )}
                        </div>
                        <div className="profile-item-actions">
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
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="setting-block share-box">
                <span className="setting-title">分享给朋友 / 导入配置</span>
                {!isClassicActive && (
                  <div className="profile-top-actions">
                    <button type="button" className="hud-btn" onClick={handleCopyShareLink}>
                      复制分享链接
                    </button>
                    <button type="button" className="hud-btn" onClick={handleCopyJson}>
                      复制 JSON
                    </button>
                  </div>
                )}
                <textarea
                  className="share-textarea"
                  rows={3}
                  placeholder="粘贴朋友发来的 ?profile=... 分享链接或 JSON"
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                />
                <button type="button" className="btn-accent-full" onClick={handleImport}>
                  导入并立即使用
                </button>
              </div>
            </>
          )}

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
