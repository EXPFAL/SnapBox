import type { ButtonHapticsMode } from '../haptics';
import { PRESET_META, type ControllerSettings, type LayoutPresetId, type StickMode } from '../layouts';
import type {
  MobileHudProfile,
  SlotLabelMode,
  SwipeCameraConfig,
} from '../mobileLayouts';
import { TouchSafeSlider } from './TouchSafeSlider';

interface SettingsDrawerProps {
  open: boolean;
  settings: ControllerSettings;
  activeMobileProfile: MobileHudProfile;
  mobileProfiles: MobileHudProfile[];
  onClose: () => void;
  onUpdate: (patch: Partial<ControllerSettings>) => void;
  onUpdateMobileProfile: (next: MobileHudProfile) => void;
  onOpenProfileManager: () => void;
  onEnterEditMode: () => void;
}

export function SettingsDrawer({
  open,
  settings,
  activeMobileProfile,
  mobileProfiles,
  onClose,
  onUpdate,
  onUpdateMobileProfile,
  onOpenProfileManager,
  onEnterEditMode,
}: SettingsDrawerProps) {
  if (!open) return null;

  const isMobileHud = settings.activeEngine === 'mobile_hud';
  const setPreset = (activePreset: LayoutPresetId) => onUpdate({ activePreset });
  const setStickMode = (stickMode: StickMode) => {
    if (isMobileHud) {
      onUpdateMobileProfile({
        ...activeMobileProfile,
        updatedAt: Date.now(),
        leftStick: { ...activeMobileProfile.leftStick, mode: stickMode },
      });
    } else {
      onUpdate({ stickMode });
    }
  };
  const setButtonHaptics = (buttonHaptics: ButtonHapticsMode) => onUpdate({ buttonHaptics });

  const patchSwipe = (patch: Partial<SwipeCameraConfig>) => {
    onUpdateMobileProfile({
      ...activeMobileProfile,
      updatedAt: Date.now(),
      swipeCamera: { ...activeMobileProfile.swipeCamera, ...patch },
    });
  };

  const stickMode = isMobileHud ? activeMobileProfile.leftStick.mode : settings.stickMode;
  const floatingFollow = isMobileHud
    ? activeMobileProfile.leftStick.floatingFollow
    : settings.floatingFollow;
  const stickTravel = isMobileHud
    ? activeMobileProfile.leftStick.travel
    : settings.stickTravel;
  const travelHint = stickTravel <= 44 ? '紧凑' : stickTravel >= 64 ? '宽行程' : '标准';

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
          {/* Layout Engine Switcher */}
          <div className="setting-block">
            <span className="setting-title">布局引擎模式</span>
            <div className="segmented">
              <button
                type="button"
                className={isMobileHud ? 'is-selected' : ''}
                onClick={() => onUpdate({ activeEngine: 'mobile_hud' })}
              >
                手游派对模式（推荐）
              </button>
              <button
                type="button"
                className={!isMobileHud ? 'is-selected' : ''}
                onClick={() => onUpdate({ activeEngine: 'classic' })}
              >
                经典 Xbox 布局
              </button>
            </div>
          </div>

          {isMobileHud ? (
            <>
              <div className="setting-block">
                <div className="setting-title-row">
                  <span className="setting-title">手游布局方案</span>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={onOpenProfileManager}
                  >
                    管理 / 分享导入
                  </button>
                </div>
                <div className="preset-grid-2">
                  {mobileProfiles.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`preset-card ${activeMobileProfile.id === p.id ? 'is-selected' : ''}`}
                      onClick={() => onUpdate({ activeMobileProfileId: p.id })}
                    >
                      <strong>
                        {p.name}
                        {!p.isBuiltin && <em className="mini-tag">自定</em>}
                      </strong>
                      <span>{p.description}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="setting-block">
                <span className="setting-title">按键标签显示</span>
                <div className="segmented-3">
                  {(
                    [
                      ['dual', '双语 (A·跳跃)'],
                      ['xbox_only', '纯 Xbox 键'],
                      ['label_only', '纯动作名'],
                    ] as Array<[SlotLabelMode, string]>
                  ).map(([id, text]) => (
                    <button
                      key={id}
                      type="button"
                      className={activeMobileProfile.labelMode === id ? 'is-selected' : ''}
                      onClick={() =>
                        onUpdateMobileProfile({
                          ...activeMobileProfile,
                          updatedAt: Date.now(),
                          labelMode: id,
                        })
                      }
                    >
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="setting-block">
              <span className="setting-title">经典预设</span>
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
          )}

          {/* Left Stick Settings */}
          <div className="setting-block">
            <span className="setting-title">左摇杆模式</span>
            <div className="segmented">
              <button
                type="button"
                className={stickMode === 'fixed' ? 'is-selected' : ''}
                onClick={() => setStickMode('fixed')}
              >
                固定摇杆
              </button>
              <button
                type="button"
                className={stickMode === 'floating' ? 'is-selected' : ''}
                onClick={() => setStickMode('floating')}
              >
                浮动摇杆（随按随出）
              </button>
            </div>
            {stickMode === 'floating' && (
              <label className="toggle-row sub-toggle">
                <span>浮动摇杆圆心微跟随（限幅跟随，默认关闭）</span>
                <span className="ui-switch">
                  <input
                    type="checkbox"
                    checked={floatingFollow}
                    onChange={(e) => {
                      if (isMobileHud) {
                        onUpdateMobileProfile({
                          ...activeMobileProfile,
                          updatedAt: Date.now(),
                          leftStick: {
                            ...activeMobileProfile.leftStick,
                            floatingFollow: e.target.checked,
                          },
                        });
                      } else {
                        onUpdate({ floatingFollow: e.target.checked });
                      }
                    }}
                  />
                  <span className="ui-switch-track">
                    <span className="ui-switch-thumb" />
                  </span>
                </span>
              </label>
            )}
            {isMobileHud && (
              <label className="toggle-row sub-toggle">
                <span>推满外圈自动触发 L3 冲刺</span>
                <span className="ui-switch">
                  <input
                    type="checkbox"
                    checked={activeMobileProfile.leftStick.outerRimSprintL3}
                    onChange={(e) =>
                      onUpdateMobileProfile({
                        ...activeMobileProfile,
                        updatedAt: Date.now(),
                        leftStick: {
                          ...activeMobileProfile.leftStick,
                          outerRimSprintL3: e.target.checked,
                        },
                      })
                    }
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
              <div className="slider-label">
                <span>摇杆行程大小</span>
                <strong>
                  {stickTravel}px · {travelHint}
                </strong>
              </div>
              <TouchSafeSlider
                id="sb-travel"
                min={38}
                max={72}
                step={2}
                value={stickTravel}
                ariaLabel="摇杆行程大小"
                onChange={(travel) => {
                  if (isMobileHud) {
                    onUpdateMobileProfile({
                      ...activeMobileProfile,
                      updatedAt: Date.now(),
                      leftStick: { ...activeMobileProfile.leftStick, travel },
                    });
                  } else {
                    onUpdate({ stickTravel: travel });
                  }
                }}
              />
            </div>

            <div className="slider-row">
              <div className="slider-label">
                <span>摇杆死区</span>
                <strong>{Math.round(settings.deadzone * 100)}%</strong>
              </div>
              <TouchSafeSlider
                id="sb-deadzone"
                min={0}
                max={0.35}
                step={0.01}
                value={settings.deadzone}
                ariaLabel="摇杆死区"
                onChange={(deadzone) => onUpdate({ deadzone })}
              />
            </div>

            <div className="slider-row">
              <div className="slider-label">
                <span>摇杆灵敏度</span>
                <strong>{settings.sensitivity.toFixed(2)}x</strong>
              </div>
              <TouchSafeSlider
                id="sb-sens"
                min={0.6}
                max={1.6}
                step={0.05}
                value={settings.sensitivity}
                ariaLabel="摇杆灵敏度"
                onChange={(sensitivity) => onUpdate({ sensitivity })}
              />
            </div>

            <div className="slider-row">
              <div className="slider-label">
                <span>按键透明度</span>
                <strong>{Math.round(settings.globalOpacity * 100)}%</strong>
              </div>
              <TouchSafeSlider
                id="sb-opacity"
                min={0.35}
                max={1.0}
                step={0.05}
                value={settings.globalOpacity}
                ariaLabel="按键透明度"
                onChange={(globalOpacity) => onUpdate({ globalOpacity })}
              />
            </div>
          </div>

          {/* Swipe Camera Tuning (Mobile HUD mode only) */}
          {isMobileHud && (
            <div className="setting-block slider-block">
              <span className="setting-title">右侧空白划屏转视角</span>
              <label className="toggle-row">
                <span>启用划屏转视角</span>
                <span className="ui-switch">
                  <input
                    type="checkbox"
                    checked={activeMobileProfile.swipeCamera.enabled}
                    onChange={(e) => patchSwipe({ enabled: e.target.checked })}
                  />
                  <span className="ui-switch-track">
                    <span className="ui-switch-thumb" />
                  </span>
                </span>
              </label>

              {activeMobileProfile.swipeCamera.enabled && (
                <>
                  <div className="slider-row">
                    <div className="slider-label">
                      <span>视角灵敏度</span>
                      <strong>{activeMobileProfile.swipeCamera.sensitivity.toFixed(2)}x</strong>
                    </div>
                    <TouchSafeSlider
                      min={0.4}
                      max={2.5}
                      step={0.05}
                      value={activeMobileProfile.swipeCamera.sensitivity}
                      ariaLabel="视角灵敏度"
                      onChange={(sensitivity) => patchSwipe({ sensitivity })}
                    />
                  </div>
                  <div className="slider-row">
                    <div className="slider-label">
                      <span>游戏死区补偿</span>
                      <strong>{Math.round(activeMobileProfile.swipeCamera.gameDeadzoneComp * 100)}%</strong>
                    </div>
                    <TouchSafeSlider
                      min={0}
                      max={0.3}
                      step={0.01}
                      value={activeMobileProfile.swipeCamera.gameDeadzoneComp}
                      ariaLabel="游戏死区补偿"
                      onChange={(gameDeadzoneComp) => patchSwipe({ gameDeadzoneComp })}
                    />
                  </div>
                  <div className="slider-row">
                    <div className="slider-label">
                      <span>加速曲线指数</span>
                      <strong>{activeMobileProfile.swipeCamera.accelerationGamma.toFixed(2)}</strong>
                    </div>
                    <TouchSafeSlider
                      min={0.6}
                      max={1.3}
                      step={0.02}
                      value={activeMobileProfile.swipeCamera.accelerationGamma}
                      ariaLabel="加速曲线指数"
                      onChange={(accelerationGamma) => patchSwipe({ accelerationGamma })}
                    />
                  </div>
                  <div className="slider-row">
                    <div className="slider-label">
                      <span>停手衰减时间</span>
                      <strong>{activeMobileProfile.swipeCamera.stopDecayMs}ms</strong>
                    </div>
                    <TouchSafeSlider
                      min={10}
                      max={60}
                      step={2}
                      value={activeMobileProfile.swipeCamera.stopDecayMs}
                      ariaLabel="停手衰减时间"
                      onChange={(stopDecayMs) => patchSwipe({ stopDecayMs })}
                    />
                  </div>
                  <label className="toggle-row">
                    <span>反转 Y 轴（上下方向）</span>
                    <span className="ui-switch">
                      <input
                        type="checkbox"
                        checked={activeMobileProfile.swipeCamera.invertY}
                        onChange={(e) => patchSwipe({ invertY: e.target.checked })}
                      />
                      <span className="ui-switch-track">
                        <span className="ui-switch-thumb" />
                      </span>
                    </span>
                  </label>
                  <label className="toggle-row">
                    <span>边缘持续转向（方便大角度转身）</span>
                    <span className="ui-switch">
                      <input
                        type="checkbox"
                        checked={activeMobileProfile.swipeCamera.edgeHoldTurn}
                        onChange={(e) => patchSwipe({ edgeHoldTurn: e.target.checked })}
                      />
                      <span className="ui-switch-track">
                        <span className="ui-switch-thumb" />
                      </span>
                    </span>
                  </label>
                  {activeMobileProfile.swipeCamera.edgeHoldTurn && (
                    <div className="slider-row">
                      <div className="slider-label">
                        <span>边缘转向速度</span>
                        <strong>{Math.round(activeMobileProfile.swipeCamera.edgeTurnSpeed * 100)}%</strong>
                      </div>
                      <TouchSafeSlider
                        min={0.2}
                        max={0.8}
                        step={0.05}
                        value={activeMobileProfile.swipeCamera.edgeTurnSpeed}
                        ariaLabel="边缘转向速度"
                        onChange={(edgeTurnSpeed) => patchSwipe({ edgeTurnSpeed })}
                      />
                    </div>
                  )}
                  <label className="toggle-row">
                    <span>划屏指尖微光反馈</span>
                    <span className="ui-switch">
                      <input
                        type="checkbox"
                        checked={activeMobileProfile.swipeCamera.showSwipeHalo}
                        onChange={(e) => patchSwipe({ showSwipeHalo: e.target.checked })}
                      />
                      <span className="ui-switch-track">
                        <span className="ui-switch-thumb" />
                      </span>
                    </span>
                  </label>
                </>
              )}
            </div>
          )}

          {/* Haptics */}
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
            {isMobileHud ? '自定义布局（增删 / 换绑 / 拖动 / 组合键）' : '自定义按键布局（拖动 / 缩放 / 显隐）'}
          </button>
        </div>
      </div>
    </div>
  );
}
