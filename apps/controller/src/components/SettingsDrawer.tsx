import type { ButtonHapticsMode } from '../haptics';
import { PRESET_META, type ControllerSettings, type LayoutPresetId, type StickMode } from '../layouts';

interface SettingsDrawerProps {
  open: boolean;
  settings: ControllerSettings;
  onClose: () => void;
  onUpdate: (patch: Partial<ControllerSettings>) => void;
  onEnterEditMode: () => void;
}

export function SettingsDrawer({
  open,
  settings,
  onClose,
  onUpdate,
  onEnterEditMode,
}: SettingsDrawerProps) {
  if (!open) return null;

  const setPreset = (activePreset: LayoutPresetId) => onUpdate({ activePreset });
  const setStickMode = (stickMode: StickMode) => onUpdate({ stickMode });
  const setButtonHaptics = (buttonHaptics: ButtonHapticsMode) => onUpdate({ buttonHaptics });
  const travelHint =
    settings.stickTravel <= 44 ? '紧凑' : settings.stickTravel >= 64 ? '宽行程' : '标准';

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="手柄设置">
      <div className="drawer-panel">
        <div className="drawer-header">
          <h2>手柄与触控设置</h2>
          <button type="button" className="hud-btn" onClick={onClose}>
            完成
          </button>
        </div>

        <div className="drawer-scroll">
          <div className="setting-block">
            <span className="setting-title">布局预设</span>
            <div className="preset-grid">
              {PRESET_META.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`preset-card ${settings.activePreset === preset.id ? 'is-selected' : ''}`}
                  onClick={() => setPreset(preset.id)}
                >
                  <strong>{preset.name}</strong>
                  <span>{preset.description}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="setting-block">
            <span className="setting-title">左摇杆模式</span>
            <div className="segmented">
              <button
                type="button"
                className={settings.stickMode === 'fixed' ? 'is-selected' : ''}
                onClick={() => setStickMode('fixed')}
              >
                固定摇杆
              </button>
              <button
                type="button"
                className={settings.stickMode === 'floating' ? 'is-selected' : ''}
                onClick={() => setStickMode('floating')}
              >
                浮动摇杆（随按随出）
              </button>
            </div>
            {settings.stickMode === 'floating' && (
              <label className="toggle-row sub-toggle">
                <span>浮动摇杆圆心跟随（反向变向更跟手）</span>
                <span className="ui-switch">
                  <input
                    type="checkbox"
                    checked={settings.floatingFollow}
                    onChange={(e) => onUpdate({ floatingFollow: e.target.checked })}
                  />
                  <span className="ui-switch-track">
                    <span className="ui-switch-thumb" />
                  </span>
                </span>
              </label>
            )}
          </div>

          <div className="setting-block slider-block">
            <div className="slider-row">
              <label htmlFor="sb-travel">
                摇杆行程大小{' '}
                <strong>
                  {settings.stickTravel}px · {travelHint}
                </strong>
              </label>
              <input
                id="sb-travel"
                type="range"
                min={38}
                max={72}
                step={2}
                value={settings.stickTravel}
                onChange={(e) => onUpdate({ stickTravel: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <label htmlFor="sb-deadzone">
                摇杆死区 <strong>{Math.round(settings.deadzone * 100)}%</strong>
              </label>
              <input
                id="sb-deadzone"
                type="range"
                min={0}
                max={0.35}
                step={0.01}
                value={settings.deadzone}
                onChange={(e) => onUpdate({ deadzone: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <label htmlFor="sb-sens">
                摇杆灵敏度 <strong>{settings.sensitivity.toFixed(2)}x</strong>
              </label>
              <input
                id="sb-sens"
                type="range"
                min={0.6}
                max={1.6}
                step={0.05}
                value={settings.sensitivity}
                onChange={(e) => onUpdate({ sensitivity: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <label htmlFor="sb-opacity">
                按键透明度 <strong>{Math.round(settings.globalOpacity * 100)}%</strong>
              </label>
              <input
                id="sb-opacity"
                type="range"
                min={0.35}
                max={1.0}
                step={0.05}
                value={settings.globalOpacity}
                onChange={(e) => onUpdate({ globalOpacity: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="setting-block">
            <span className="setting-title">按键微震动手感（Android）</span>
            <div className="segmented-3">
              <button
                type="button"
                className={settings.buttonHaptics === 'off' ? 'is-selected' : ''}
                onClick={() => setButtonHaptics('off')}
              >
                关闭
              </button>
              <button
                type="button"
                className={settings.buttonHaptics === 'light' ? 'is-selected' : ''}
                onClick={() => setButtonHaptics('light')}
              >
                轻触咔哒
              </button>
              <button
                type="button"
                className={settings.buttonHaptics === 'medium' ? 'is-selected' : ''}
                onClick={() => setButtonHaptics('medium')}
              >
                强力反馈
              </button>
            </div>
          </div>

          <div className="setting-block toggle-block">
            <label className="toggle-row">
              <span>Android 马达震动反馈</span>
              <span className="ui-switch">
                <input
                  type="checkbox"
                  checked={settings.hapticsEnabled}
                  onChange={(e) => onUpdate({ hapticsEnabled: e.target.checked })}
                />
                <span className="ui-switch-track">
                  <span className="ui-switch-thumb" />
                </span>
              </span>
            </label>
            <label className="toggle-row">
              <span>屏幕边缘震动脉冲（iOS 推荐）</span>
              <span className="ui-switch">
                <input
                  type="checkbox"
                  checked={settings.visualRumbleEnabled}
                  onChange={(e) => onUpdate({ visualRumbleEnabled: e.target.checked })}
                />
                <span className="ui-switch-track">
                  <span className="ui-switch-thumb" />
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="drawer-footer">
          <button type="button" className="btn-accent-full" onClick={onEnterEditMode}>
            自定义按键布局（拖动 / 缩放 / 显隐）
          </button>
        </div>
      </div>
    </div>
  );
}
