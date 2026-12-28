import { useState } from 'react';
import { ChevronDown, ChevronUp, Maximize, RefreshCw } from 'lucide-react';
import type {
  ButtonSizePreset,
  CameraSpeedPreset,
  ControllerSettings,
  HapticsLevel,
  StickMode,
} from '../layouts';
import type {
  CameraControlMode,
  MobileHudProfile,
  SlotLabelMode,
  SwipeCameraConfig,
} from '../mobileLayouts';
import { TouchSafeSlider } from './TouchSafeSlider';

interface FeelSettingsDrawerProps {
  open: boolean;
  settings: ControllerSettings;
  isClassic: boolean;
  activeTouchProfile: MobileHudProfile;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<ControllerSettings>) => void;
  onUpdateTouchProfile: (next: MobileHudProfile) => void;
  onReconnect: () => void;
}

export function FeelSettingsDrawer({
  open,
  settings,
  isClassic,
  activeTouchProfile,
  onClose,
  onUpdateSettings,
  onUpdateTouchProfile,
  onReconnect,
}: FeelSettingsDrawerProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  if (!open) return null;

  const stickMode = isClassic ? settings.stickMode : activeTouchProfile.leftStick.mode;
  const floatingFollow = isClassic
    ? settings.floatingFollow
    : activeTouchProfile.leftStick.floatingFollow;
  const stickTravel = isClassic ? settings.stickTravel : activeTouchProfile.leftStick.travel;

  const setStickMode = (mode: StickMode) => {
    if (isClassic) {
      onUpdateSettings({ stickMode: mode });
    } else {
      onUpdateTouchProfile({
        ...activeTouchProfile,
        updatedAt: Date.now(),
        leftStick: { ...activeTouchProfile.leftStick, mode },
      });
    }
  };

  const setCameraMode = (cameraMode: CameraControlMode) => {
    onUpdateTouchProfile({
      ...activeTouchProfile,
      updatedAt: Date.now(),
      cameraMode,
      swipeCamera: {
        ...activeTouchProfile.swipeCamera,
        enabled: cameraMode !== 'off',
      },
    });
  };

  const patchSwipe = (patch: Partial<SwipeCameraConfig>) => {
    onUpdateTouchProfile({
      ...activeTouchProfile,
      updatedAt: Date.now(),
      swipeCamera: { ...activeTouchProfile.swipeCamera, ...patch },
    });
  };

  const setHapticsLevel = (level: HapticsLevel) => {
    if (level === 'off') {
      onUpdateSettings({
        hapticsLevel: 'off',
        hapticsEnabled: false,
        buttonHaptics: 'off',
        visualRumbleEnabled: false,
      });
    } else if (level === 'light') {
      onUpdateSettings({
        hapticsLevel: 'light',
        hapticsEnabled: true,
        buttonHaptics: 'light',
        visualRumbleEnabled: true,
      });
    } else {
      onUpdateSettings({
        hapticsLevel: 'strong',
        hapticsEnabled: true,
        buttonHaptics: 'medium',
        visualRumbleEnabled: true,
      });
    }
  };

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="手感设置"
      onClick={onClose}
    >
      <div className="drawer-panel feel-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h2>手感设置</h2>
          <button type="button" className="hud-btn is-active" onClick={onClose}>
            完成
          </button>
        </div>

        <div className="drawer-scroll">
          {/* 1. Stick mode */}
          <div className="setting-block">
            <span className="setting-title">左摇杆模式</span>
            <div className="segmented">
              <button
                type="button"
                className={stickMode === 'floating' ? 'is-selected' : ''}
                onClick={() => setStickMode('floating')}
              >
                浮动摇杆（推荐）
              </button>
              <button
                type="button"
                className={stickMode === 'fixed' ? 'is-selected' : ''}
                onClick={() => setStickMode('fixed')}
              >
                固定摇杆
              </button>
            </div>
          </div>

          {/* 2. Button size */}
          <div className="setting-block">
            <span className="setting-title">按键大小</span>
            <div className="segmented-3">
              {(
                [
                  ['small', '小'],
                  ['standard', '标准'],
                  ['large', '大'],
                ] as Array<[ButtonSizePreset, string]>
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  className={settings.buttonSizePreset === id ? 'is-selected' : ''}
                  onClick={() => onUpdateSettings({ buttonSizePreset: id })}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Camera mode & speed */}
          {!isClassic && (
            <div className="setting-block">
              <span className="setting-title">视角控制</span>
              <div className="segmented-3">
                {(
                  [
                    ['off', '关闭防误触'],
                    ['swipe', '独立区划屏'],
                    ['right_stick', '浮动右摇杆'],
                  ] as Array<[CameraControlMode, string]>
                ).map(([id, text]) => (
                  <button
                    key={id}
                    type="button"
                    className={activeTouchProfile.cameraMode === id ? 'is-selected' : ''}
                    onClick={() => setCameraMode(id)}
                  >
                    {text}
                  </button>
                ))}
              </div>
              {activeTouchProfile.cameraMode !== 'off' && (
                <>
                  <div className="segmented-3" style={{ marginTop: 4 }}>
                    {(
                      [
                        ['slow', '速度：慢'],
                        ['standard', '速度：标准'],
                        ['fast', '速度：快'],
                      ] as Array<[CameraSpeedPreset, string]>
                    ).map(([id, text]) => (
                      <button
                        key={id}
                        type="button"
                        className={settings.cameraSpeedPreset === id ? 'is-selected' : ''}
                        onClick={() => onUpdateSettings({ cameraSpeedPreset: id })}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                  <label className="toggle-row sub-toggle">
                    <span>反转上下视角（Y 轴）</span>
                    <span className="ui-switch">
                      <input
                        type="checkbox"
                        checked={activeTouchProfile.swipeCamera.invertY}
                        onChange={(e) => patchSwipe({ invertY: e.target.checked })}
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

          {/* 4. Haptics */}
          <div className="setting-block">
            <span className="setting-title">震动反馈（含 iOS 边缘光效）</span>
            <div className="segmented-3">
              {(
                [
                  ['off', '关闭'],
                  ['light', '轻微'],
                  ['strong', '强烈'],
                ] as Array<[HapticsLevel, string]>
              ).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  className={settings.hapticsLevel === id ? 'is-selected' : ''}
                  onClick={() => setHapticsLevel(id)}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          {/* 5. Connection & Screen */}
          <div className="setting-block">
            <span className="setting-title">连接与显示</span>
            <div className="segmented">
              <button
                type="button"
                className="feel-action-btn"
                onClick={() => {
                  onReconnect();
                  onClose();
                }}
              >
                <RefreshCw size={15} />
                重新连接主机
              </button>
              <button type="button" className="feel-action-btn" onClick={handleFullscreen}>
                <Maximize size={15} />
                切换全屏显示
              </button>
            </div>
          </div>

          {/* Collapsible Advanced Tuning */}
          <div className="advanced-accordion">
            <button
              type="button"
              className="advanced-toggle-btn"
              onClick={() => setAdvancedOpen((v) => !v)}
            >
              <span>高级参数微调（死区 / 曲线 / 衰减 / 标签）</span>
              {advancedOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {advancedOpen && (
              <div className="advanced-body">
                {!isClassic && (
                  <>
                    <div className="setting-block">
                      <span className="setting-title">按键标签显示</span>
                      <div className="segmented-3">
                        {(
                          [
                            ['xbox_only', '纯 Xbox 键'],
                            ['dual', '双语 (A·跳)'],
                            ['label_only', '纯动作名'],
                          ] as Array<[SlotLabelMode, string]>
                        ).map(([id, text]) => (
                          <button
                            key={id}
                            type="button"
                            className={activeTouchProfile.labelMode === id ? 'is-selected' : ''}
                            onClick={() =>
                              onUpdateTouchProfile({
                                ...activeTouchProfile,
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

                    <label className="toggle-row">
                      <span>推满左摇杆自动触发奔跑（L3）</span>
                      <span className="ui-switch">
                        <input
                          type="checkbox"
                          checked={activeTouchProfile.leftStick.outerRimSprintL3}
                          onChange={(e) =>
                            onUpdateTouchProfile({
                              ...activeTouchProfile,
                              updatedAt: Date.now(),
                              leftStick: {
                                ...activeTouchProfile.leftStick,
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
                  </>
                )}

                {stickMode === 'floating' && (
                  <label className="toggle-row">
                    <span>浮动摇杆圆心微跟随</span>
                    <span className="ui-switch">
                      <input
                        type="checkbox"
                        checked={floatingFollow}
                        onChange={(e) => {
                          if (isClassic) {
                            onUpdateSettings({ floatingFollow: e.target.checked });
                          } else {
                            onUpdateTouchProfile({
                              ...activeTouchProfile,
                              updatedAt: Date.now(),
                              leftStick: {
                                ...activeTouchProfile.leftStick,
                                floatingFollow: e.target.checked,
                              },
                            });
                          }
                        }}
                      />
                      <span className="ui-switch-track">
                        <span className="ui-switch-thumb" />
                      </span>
                    </span>
                  </label>
                )}

                <div className="slider-row">
                  <div className="slider-label">
                    <span>按键透明度</span>
                    <strong>{Math.round(settings.globalOpacity * 100)}%</strong>
                  </div>
                  <TouchSafeSlider
                    min={0.35}
                    max={1.0}
                    step={0.05}
                    value={settings.globalOpacity}
                    ariaLabel="按键透明度"
                    onChange={(globalOpacity) => onUpdateSettings({ globalOpacity })}
                  />
                </div>

                <div className="slider-row">
                  <div className="slider-label">
                    <span>摇杆行程</span>
                    <strong>{stickTravel}px</strong>
                  </div>
                  <TouchSafeSlider
                    min={38}
                    max={72}
                    step={2}
                    value={stickTravel}
                    ariaLabel="摇杆行程"
                    onChange={(travel) => {
                      if (isClassic) {
                        onUpdateSettings({ stickTravel: travel });
                      } else {
                        onUpdateTouchProfile({
                          ...activeTouchProfile,
                          updatedAt: Date.now(),
                          leftStick: { ...activeTouchProfile.leftStick, travel },
                        });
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
                    min={0}
                    max={0.35}
                    step={0.01}
                    value={settings.deadzone}
                    ariaLabel="摇杆死区"
                    onChange={(deadzone) => onUpdateSettings({ deadzone })}
                  />
                </div>

                <div className="slider-row">
                  <div className="slider-label">
                    <span>摇杆灵敏度</span>
                    <strong>{settings.sensitivity.toFixed(2)}x</strong>
                  </div>
                  <TouchSafeSlider
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={settings.sensitivity}
                    ariaLabel="摇杆灵敏度"
                    onChange={(sensitivity) => onUpdateSettings({ sensitivity })}
                  />
                </div>

                {!isClassic && activeTouchProfile.cameraMode === 'swipe' && (
                  <>
                    <div className="slider-row">
                      <div className="slider-label">
                        <span>划屏视角灵敏度微调</span>
                        <strong>{activeTouchProfile.swipeCamera.sensitivity.toFixed(2)}x</strong>
                      </div>
                      <TouchSafeSlider
                        min={0.4}
                        max={2.5}
                        step={0.05}
                        value={activeTouchProfile.swipeCamera.sensitivity}
                        ariaLabel="划屏视角灵敏度"
                        onChange={(sensitivity) => patchSwipe({ sensitivity })}
                      />
                    </div>
                    <div className="slider-row">
                      <div className="slider-label">
                        <span>游戏死区补偿</span>
                        <strong>
                          {Math.round(activeTouchProfile.swipeCamera.gameDeadzoneComp * 100)}%
                        </strong>
                      </div>
                      <TouchSafeSlider
                        min={0}
                        max={0.3}
                        step={0.01}
                        value={activeTouchProfile.swipeCamera.gameDeadzoneComp}
                        ariaLabel="游戏死区补偿"
                        onChange={(gameDeadzoneComp) => patchSwipe({ gameDeadzoneComp })}
                      />
                    </div>
                    <div className="slider-row">
                      <div className="slider-label">
                        <span>加速曲线指数</span>
                        <strong>
                          {activeTouchProfile.swipeCamera.accelerationGamma.toFixed(2)}
                        </strong>
                      </div>
                      <TouchSafeSlider
                        min={0.6}
                        max={1.3}
                        step={0.02}
                        value={activeTouchProfile.swipeCamera.accelerationGamma}
                        ariaLabel="加速曲线指数"
                        onChange={(accelerationGamma) => patchSwipe({ accelerationGamma })}
                      />
                    </div>
                    <div className="slider-row">
                      <div className="slider-label">
                        <span>停手衰减时间</span>
                        <strong>{activeTouchProfile.swipeCamera.stopDecayMs}ms</strong>
                      </div>
                      <TouchSafeSlider
                        min={10}
                        max={60}
                        step={2}
                        value={activeTouchProfile.swipeCamera.stopDecayMs}
                        ariaLabel="停手衰减时间"
                        onChange={(stopDecayMs) => patchSwipe({ stopDecayMs })}
                      />
                    </div>
                    <label className="toggle-row">
                      <span>右边缘持续转向（大角度转身）</span>
                      <span className="ui-switch">
                        <input
                          type="checkbox"
                          checked={activeTouchProfile.swipeCamera.edgeHoldTurn}
                          onChange={(e) => patchSwipe({ edgeHoldTurn: e.target.checked })}
                        />
                        <span className="ui-switch-track">
                          <span className="ui-switch-thumb" />
                        </span>
                      </span>
                    </label>
                    {activeTouchProfile.swipeCamera.edgeHoldTurn && (
                      <div className="slider-row">
                        <div className="slider-label">
                          <span>边缘转向速度</span>
                          <strong>
                            {Math.round(activeTouchProfile.swipeCamera.edgeTurnSpeed * 100)}%
                          </strong>
                        </div>
                        <TouchSafeSlider
                          min={0.2}
                          max={0.8}
                          step={0.05}
                          value={activeTouchProfile.swipeCamera.edgeTurnSpeed}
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
                          checked={activeTouchProfile.swipeCamera.showSwipeHalo}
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
          </div>
        </div>
      </div>
    </div>
  );
}
