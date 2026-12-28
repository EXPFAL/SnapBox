import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { ButtonMask, SLOT_THEMES } from '@snapbox/protocol';
import {
  getStoredNickname,
  type ControllerSessionState,
  type SnapBoxConnection,
} from '../connection';
import {
  ALL_CONTROL_IDS,
  CONTROL_LABELS,
  PRESET_META,
  getEffectiveLayout,
  resetPresetLayout,
  updateControlPlacement,
  type ControlId,
  type ControllerSettings,
} from '../layouts';
import { TouchInputAggregator, applyStickCurve, resolveDpad8Way, type StickSide } from '../touchEngine';

interface GamepadCanvasProps {
  connection: SnapBoxConnection;
  session: ControllerSessionState;
  settings: ControllerSettings;
  editing: boolean;
  onOpenSettings: () => void;
  onSetEditing: (editing: boolean) => void;
  onChangeSettings: (next: ControllerSettings) => void;
}

interface FloatingStickState {
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
}

const STICK_RADIUS = 44;
const DPAD_DEAD_RADIUS = 14;

export function GamepadCanvas({
  connection,
  session,
  settings,
  editing,
  onOpenSettings,
  onSetEditing,
  onChangeSettings,
}: GamepadCanvasProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const aggregatorRef = useRef(new TouchInputAggregator());
  const stickOriginsRef = useRef<Record<StickSide, { cx: number; cy: number } | null>>({
    left: null,
    right: null,
  });
  const dragRef = useRef<{
    pointerId: number;
    controlId: ControlId;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const [nickname, setNickname] = useState(getStoredNickname);
  const [showPortraitTip, setShowPortraitTip] = useState(true);
  const [selectedControl, setSelectedControl] = useState<ControlId>('left_stick');
  const [visualButtons, setVisualButtons] = useState(0);
  const [visualLt, setVisualLt] = useState(0);
  const [visualRt, setVisualRt] = useState(0);
  const [lsKnob, setLsKnob] = useState({ x: 0, y: 0 });
  const [rsKnob, setRsKnob] = useState({ x: 0, y: 0 });
  const [floatingStick, setFloatingStick] = useState<FloatingStickState | null>(null);

  const layout = useMemo(() => getEffectiveLayout(settings), [settings]);
  const presetMeta = PRESET_META.find((p) => p.id === settings.activePreset) ?? PRESET_META[0];
  const hiddenControls = ALL_CONTROL_IDS.filter((id) => !layout[id].visible);

  const syncVisualAndSend = useCallback(() => {
    const state = aggregatorRef.current.getState();
    setVisualButtons(state.buttons);
    setVisualLt(state.lt);
    setVisualRt(state.rt);
    connection.sendInput(state);
  }, [connection]);

  const clearAllInputs = useCallback(() => {
    aggregatorRef.current.resetAll();
    stickOriginsRef.current = { left: null, right: null };
    setVisualButtons(0);
    setVisualLt(0);
    setVisualRt(0);
    setLsKnob({ x: 0, y: 0 });
    setRsKnob({ x: 0, y: 0 });
    setFloatingStick(null);
    connection.sendForceNeutral();
  }, [connection]);

  // Force neutral whenever entering edit mode or losing page visibility/focus.
  useEffect(() => {
    if (editing) {
      clearAllInputs();
    }
  }, [editing, clearAllInputs]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) clearAllInputs();
    };
    const onBlur = () => clearAllInputs();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
    };
  }, [clearAllInputs]);

  // Layout editor drag handlers
  const handleEditPointerDown = (controlId: ControlId) => (e: PointerEvent<HTMLDivElement>) => {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedControl(controlId);
    dragRef.current = {
      pointerId: e.pointerId,
      controlId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layout[controlId].x,
      startY: layout[controlId].y,
    };
  };

  const handleEditPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!editing || !drag || drag.pointerId !== e.pointerId) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    e.preventDefault();
    const dxPct = ((e.clientX - drag.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startClientY) / rect.height) * 100;
    onChangeSettings(
      updateControlPlacement(settings, settings.activePreset, drag.controlId, {
        x: drag.startX + dxPct,
        y: drag.startY + dyPct,
      }),
    );
  };

  const handleEditPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  // Digital buttons
  const onBtnDown = (mask: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (editing) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    aggregatorRef.current.setButton(e.pointerId, mask);
    syncVisualAndSend();
  };

  const onBtnUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (editing) return;
    e.preventDefault();
    e.stopPropagation();
    if (aggregatorRef.current.releasePointer(e.pointerId)) {
      syncVisualAndSend();
    }
  };

  // Triggers (LT/RT)
  const onTriggerDown = (side: 'left' | 'right') => (e: PointerEvent<HTMLButtonElement>) => {
    if (editing) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    aggregatorRef.current.setTrigger(e.pointerId, side, 1);
    syncVisualAndSend();
  };

  const onTriggerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (editing) return;
    e.preventDefault();
    e.stopPropagation();
    if (aggregatorRef.current.releasePointer(e.pointerId)) {
      syncVisualAndSend();
    }
  };

  // 8-Way Sliding D-Pad
  const applyDpadFromPointer = (el: HTMLElement, pointerId: number, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const mask = resolveDpad8Way(dx, dy, DPAD_DEAD_RADIUS);
    aggregatorRef.current.setDpad(pointerId, mask);
    syncVisualAndSend();
  };

  const onDpadDown = (e: PointerEvent<HTMLDivElement>) => {
    if (editing) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    applyDpadFromPointer(e.currentTarget, e.pointerId, e.clientX, e.clientY);
  };

  const onDpadMove = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    e.preventDefault();
    applyDpadFromPointer(e.currentTarget, e.pointerId, e.clientX, e.clientY);
  };

  const onDpadUp = (e: PointerEvent<HTMLDivElement>) => {
    if (editing) return;
    e.preventDefault();
    if (aggregatorRef.current.releasePointer(e.pointerId)) {
      syncVisualAndSend();
    }
  };

  // Analog sticks (fixed & floating)
  const updateStickVector = (side: StickSide, pointerId: number, clientX: number, clientY: number) => {
    const origin = stickOriginsRef.current[side];
    if (!origin) return;
    let dx = clientX - origin.cx;
    let dy = clientY - origin.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }

    const rawNx = dx / STICK_RADIUS;
    const rawNy = -dy / STICK_RADIUS; // screen +down -> stick +up
    const curved = applyStickCurve(rawNx, rawNy, settings.deadzone, settings.sensitivity);
    if (!aggregatorRef.current.setStick(pointerId, side, curved.x, curved.y)) {
      return;
    }

    if (side === 'left') {
      setLsKnob({ x: dx, y: dy });
      if (settings.stickMode === 'floating') {
        setFloatingStick((prev) => (prev ? { ...prev, knobX: dx, knobY: dy } : null));
      }
    } else {
      setRsKnob({ x: dx, y: dy });
    }
    syncVisualAndSend();
  };

  const onFixedStickDown = (side: StickSide) => (e: PointerEvent<HTMLDivElement>) => {
    if (editing) return;
    if (aggregatorRef.current.hasStickOwner(side)) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    stickOriginsRef.current[side] = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
    updateStickVector(side, e.pointerId, e.clientX, e.clientY);
  };

  const onFixedStickMove = (side: StickSide) => (e: PointerEvent<HTMLDivElement>) => {
    if (editing || aggregatorRef.current.getStickOwner(side) !== e.pointerId) return;
    e.preventDefault();
    updateStickVector(side, e.pointerId, e.clientX, e.clientY);
  };

  const onFixedStickUp = (side: StickSide) => (e: PointerEvent<HTMLDivElement>) => {
    if (editing || aggregatorRef.current.getStickOwner(side) !== e.pointerId) return;
    e.preventDefault();
    stickOriginsRef.current[side] = null;
    aggregatorRef.current.releasePointer(e.pointerId);
    if (side === 'left') {
      setLsKnob({ x: 0, y: 0 });
    } else {
      setRsKnob({ x: 0, y: 0 });
    }
    syncVisualAndSend();
  };

  // Floating left-stick zone
  const onFloatingDown = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || settings.stickMode !== 'floating') return;
    if (aggregatorRef.current.hasStickOwner('left')) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickOriginsRef.current.left = { cx: e.clientX, cy: e.clientY };
    setFloatingStick({
      originX: e.clientX - rect.left,
      originY: e.clientY - rect.top,
      knobX: 0,
      knobY: 0,
    });
    aggregatorRef.current.setStick(e.pointerId, 'left', 0, 0);
    syncVisualAndSend();
  };

  const onFloatingMove = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || aggregatorRef.current.getStickOwner('left') !== e.pointerId) return;
    e.preventDefault();
    updateStickVector('left', e.pointerId, e.clientX, e.clientY);
  };

  const onFloatingUp = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || aggregatorRef.current.getStickOwner('left') !== e.pointerId) return;
    e.preventDefault();
    stickOriginsRef.current.left = null;
    aggregatorRef.current.releasePointer(e.pointerId);
    setFloatingStick(null);
    setLsKnob({ x: 0, y: 0 });
    syncVisualAndSend();
  };

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const wrapStyle = (id: ControlId): CSSProperties => {
    const p = layout[id];
    return {
      left: `${p.x}%`,
      top: `${p.y}%`,
      transform: `translate(-50%, -50%) scale(${p.scale})`,
      opacity: editing ? (p.visible ? 1 : 0.3) : settings.globalOpacity,
    };
  };

  const renderControlShell = (id: ControlId, content: React.ReactNode) => {
    const p = layout[id];
    if (!p.visible && !editing) return null;
    // In floating mode (when not editing), hide the static left stick base until touched.
    if (id === 'left_stick' && settings.stickMode === 'floating' && !editing) return null;

    return (
      <div
        key={id}
        className={`ctrl-anchor ${editing ? 'is-editing' : ''} ${editing && selectedControl === id ? 'is-selected' : ''}`}
        style={wrapStyle(id)}
        onPointerDown={handleEditPointerDown(id)}
        onPointerMove={handleEditPointerMove}
        onPointerUp={handleEditPointerUp}
        onPointerCancel={handleEditPointerUp}
      >
        {content}
        {editing && <span className="edit-tag">{CONTROL_LABELS[id]}</span>}
      </div>
    );
  };

  const theme = session.slot !== null ? SLOT_THEMES[session.slot] : SLOT_THEMES[0];
  const isDown = (mask: number) => (visualButtons & mask) !== 0;
  const rumbleStrength = settings.visualRumbleEnabled
    ? Math.max(session.rumble.largeMotor, session.rumble.smallMotor) / 255
    : 0;
  const selectedPlacement = layout[selectedControl];

  return (
    <div
      className={`gamepad-root ${editing ? 'mode-editing' : ''}`}
      style={
        {
          '--player-color': theme.color,
          boxShadow:
            rumbleStrength > 0.04
              ? `inset 0 0 ${Math.round(52 * rumbleStrength)}px ${theme.color}`
              : undefined,
        } as CSSProperties
      }
    >
      {showPortraitTip && !editing && (
        <div className="portrait-tip">
          <span>横屏握持手机体验更佳</span>
          <button type="button" onClick={() => setShowPortraitTip(false)}>
            知道了
          </button>
        </div>
      )}

      <header className="hud-bar">
        <div className="hud-left">
          <span className="hud-slot">{session.slot !== null ? theme.label : '--'}</span>
          <input
            className="hud-nickname"
            value={nickname}
            maxLength={24}
            aria-label="玩家昵称"
            onChange={(e) => {
              setNickname(e.target.value);
              connection.setNickname(e.target.value);
            }}
          />
          <span className="preset-pill">{presetMeta.name}</span>
        </div>

        <div className="hud-center">
          <span className={`conn-dot phase-${session.phase}`} />
          <span className="conn-text">
            {session.phase === 'connected'
              ? `${session.rttMs !== null ? `${session.rttMs.toFixed(0)}ms` : '已连接'}${session.previewMode ? ' · 预览' : ''}`
              : session.phase === 'reconnecting'
                ? '重连中...'
                : session.phase === 'error'
                  ? '已断开'
                  : '连接中...'}
          </span>
        </div>

        <div className="hud-right">
          <button type="button" className="hud-btn" onClick={onOpenSettings}>
            设置
          </button>
          <button
            type="button"
            className={`hud-btn ${editing ? 'is-active' : ''}`}
            onClick={() => onSetEditing(!editing)}
          >
            {editing ? '完成' : '布局'}
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={() => connection.manualReconnect()}
          >
            重连
          </button>
          <button type="button" className="hud-btn" onClick={handleFullscreen}>
            全屏
          </button>
        </div>
      </header>

      {session.errorMessage && !editing && (
        <div className="error-overlay">
          <div className="error-card">
            <p>{session.errorMessage}</p>
            <button type="button" onClick={() => connection.manualReconnect()}>
              重新连接
            </button>
          </div>
        </div>
      )}

      <div ref={canvasRef} className={`gamepad-canvas ${editing ? 'show-grid' : ''}`}>
        {/* Floating left stick capture zone */}
        {!editing && settings.stickMode === 'floating' && layout.left_stick.visible && (
          <div
            className="floating-stick-zone"
            onPointerDown={onFloatingDown}
            onPointerMove={onFloatingMove}
            onPointerUp={onFloatingUp}
            onPointerCancel={onFloatingUp}
            aria-label="浮动左摇杆区域"
          >
            {!floatingStick && (
              <span className="floating-hint">左侧任意按下移动摇杆</span>
            )}
            {floatingStick && (
              <div
                className="stick-pad floating-ring"
                style={{
                  left: `${floatingStick.originX}px`,
                  top: `${floatingStick.originY}px`,
                  opacity: settings.globalOpacity,
                }}
              >
                <div
                  className="stick-knob"
                  style={{
                    transform: `translate(${floatingStick.knobX}px, ${floatingStick.knobY}px)`,
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* Triggers & Shoulders */}
        {renderControlShell(
          'lt',
          <button
            type="button"
            className={`pad-btn shoulder-btn trigger-btn ${visualLt > 0 ? 'is-down' : ''}`}
            onPointerDown={onTriggerDown('left')}
            onPointerUp={onTriggerUp}
            onPointerCancel={onTriggerUp}
          >
            LT
          </button>,
        )}
        {renderControlShell(
          'lb',
          <button
            type="button"
            className={`pad-btn shoulder-btn ${isDown(ButtonMask.LEFT_SHOULDER) ? 'is-down' : ''}`}
            onPointerDown={onBtnDown(ButtonMask.LEFT_SHOULDER)}
            onPointerUp={onBtnUp}
            onPointerCancel={onBtnUp}
          >
            LB
          </button>,
        )}
        {renderControlShell(
          'rb',
          <button
            type="button"
            className={`pad-btn shoulder-btn ${isDown(ButtonMask.RIGHT_SHOULDER) ? 'is-down' : ''}`}
            onPointerDown={onBtnDown(ButtonMask.RIGHT_SHOULDER)}
            onPointerUp={onBtnUp}
            onPointerCancel={onBtnUp}
          >
            RB
          </button>,
        )}
        {renderControlShell(
          'rt',
          <button
            type="button"
            className={`pad-btn shoulder-btn trigger-btn ${visualRt > 0 ? 'is-down' : ''}`}
            onPointerDown={onTriggerDown('right')}
            onPointerUp={onTriggerUp}
            onPointerCancel={onTriggerUp}
          >
            RT
          </button>,
        )}

        {/* Fixed Left Stick */}
        {renderControlShell(
          'left_stick',
          <div
            className="stick-pad"
            onPointerDown={onFixedStickDown('left')}
            onPointerMove={onFixedStickMove('left')}
            onPointerUp={onFixedStickUp('left')}
            onPointerCancel={onFixedStickUp('left')}
            aria-label="左摇杆"
          >
            <div
              className="stick-knob"
              style={{ transform: `translate(${lsKnob.x}px, ${lsKnob.y}px)` }}
            />
          </div>,
        )}

        {/* Right Stick */}
        {renderControlShell(
          'right_stick',
          <div
            className="stick-pad stick-pad-sm"
            onPointerDown={onFixedStickDown('right')}
            onPointerMove={onFixedStickMove('right')}
            onPointerUp={onFixedStickUp('right')}
            onPointerCancel={onFixedStickUp('right')}
            aria-label="右摇杆"
          >
            <div
              className="stick-knob"
              style={{ transform: `translate(${rsKnob.x}px, ${rsKnob.y}px)` }}
            />
          </div>,
        )}

        {/* 8-Way Sliding D-Pad */}
        {renderControlShell(
          'dpad',
          <div
            className="dpad"
            onPointerDown={onDpadDown}
            onPointerMove={onDpadMove}
            onPointerUp={onDpadUp}
            onPointerCancel={onDpadUp}
            aria-label="八向滑动十字键"
          >
            <div className={`dpad-cell dpad-up ${isDown(ButtonMask.DPAD_UP) ? 'is-down' : ''}`}>▲</div>
            <div className={`dpad-cell dpad-left ${isDown(ButtonMask.DPAD_LEFT) ? 'is-down' : ''}`}>◀</div>
            <div className="dpad-center-dot" />
            <div className={`dpad-cell dpad-right ${isDown(ButtonMask.DPAD_RIGHT) ? 'is-down' : ''}`}>▶</div>
            <div className={`dpad-cell dpad-down ${isDown(ButtonMask.DPAD_DOWN) ? 'is-down' : ''}`}>▼</div>
          </div>,
        )}

        {/* ABXY Cluster */}
        {renderControlShell(
          'abxy',
          <div className="abxy-diamond">
            <button
              type="button"
              className={`pad-btn face-btn btn-y ${isDown(ButtonMask.Y) ? 'is-down' : ''}`}
              onPointerDown={onBtnDown(ButtonMask.Y)}
              onPointerUp={onBtnUp}
              onPointerCancel={onBtnUp}
            >
              Y
            </button>
            <button
              type="button"
              className={`pad-btn face-btn btn-x ${isDown(ButtonMask.X) ? 'is-down' : ''}`}
              onPointerDown={onBtnDown(ButtonMask.X)}
              onPointerUp={onBtnUp}
              onPointerCancel={onBtnUp}
            >
              X
            </button>
            <button
              type="button"
              className={`pad-btn face-btn btn-b ${isDown(ButtonMask.B) ? 'is-down' : ''}`}
              onPointerDown={onBtnDown(ButtonMask.B)}
              onPointerUp={onBtnUp}
              onPointerCancel={onBtnUp}
            >
              B
            </button>
            <button
              type="button"
              className={`pad-btn face-btn btn-a ${isDown(ButtonMask.A) ? 'is-down' : ''}`}
              onPointerDown={onBtnDown(ButtonMask.A)}
              onPointerUp={onBtnUp}
              onPointerCancel={onBtnUp}
            >
              A
            </button>
          </div>,
        )}

        {/* Center System Buttons */}
        {renderControlShell(
          'back',
          <button
            type="button"
            className={`pad-btn mini-btn ${isDown(ButtonMask.BACK) ? 'is-down' : ''}`}
            onPointerDown={onBtnDown(ButtonMask.BACK)}
            onPointerUp={onBtnUp}
            onPointerCancel={onBtnUp}
            aria-label="View / Back"
          >
            ⧉
          </button>,
        )}
        {renderControlShell(
          'guide',
          <button
            type="button"
            className={`pad-btn sys-btn ${isDown(ButtonMask.GUIDE) ? 'is-down' : ''}`}
            onPointerDown={onBtnDown(ButtonMask.GUIDE)}
            onPointerUp={onBtnUp}
            onPointerCancel={onBtnUp}
            aria-label="Xbox 键"
          >
            X
          </button>,
        )}
        {renderControlShell(
          'start',
          <button
            type="button"
            className={`pad-btn mini-btn ${isDown(ButtonMask.START) ? 'is-down' : ''}`}
            onPointerDown={onBtnDown(ButtonMask.START)}
            onPointerUp={onBtnUp}
            onPointerCancel={onBtnUp}
            aria-label="Menu / Start"
          >
            ☰
          </button>,
        )}

        {/* L3 / R3 */}
        {renderControlShell(
          'l3',
          <button
            type="button"
            className={`pad-btn thumb-btn ${isDown(ButtonMask.LEFT_THUMB) ? 'is-down' : ''}`}
            onPointerDown={onBtnDown(ButtonMask.LEFT_THUMB)}
            onPointerUp={onBtnUp}
            onPointerCancel={onBtnUp}
          >
            L3
          </button>,
        )}
        {renderControlShell(
          'r3',
          <button
            type="button"
            className={`pad-btn thumb-btn ${isDown(ButtonMask.RIGHT_THUMB) ? 'is-down' : ''}`}
            onPointerDown={onBtnDown(ButtonMask.RIGHT_THUMB)}
            onPointerUp={onBtnUp}
            onPointerCancel={onBtnUp}
          >
            R3
          </button>,
        )}

        {/* Floating Visual Layout Editor Toolbar */}
        {editing && (
          <div className="editor-bar">
            <div className="editor-row">
              <strong className="editor-selected">{CONTROL_LABELS[selectedControl]}</strong>
              <label className="editor-scale">
                <span>缩放 {selectedPlacement.scale.toFixed(2)}x</span>
                <input
                  type="range"
                  min={0.65}
                  max={1.6}
                  step={0.05}
                  value={selectedPlacement.scale}
                  onChange={(e) =>
                    onChangeSettings(
                      updateControlPlacement(settings, settings.activePreset, selectedControl, {
                        scale: Number(e.target.value),
                      }),
                    )
                  }
                />
              </label>
              <button
                type="button"
                className="hud-btn"
                onClick={() =>
                  onChangeSettings(
                    updateControlPlacement(settings, settings.activePreset, selectedControl, {
                      visible: !selectedPlacement.visible,
                    }),
                  )
                }
              >
                {selectedPlacement.visible ? '隐藏' : '显示'}
              </button>
              <button
                type="button"
                className="hud-btn"
                onClick={() => onChangeSettings(resetPresetLayout(settings, settings.activePreset))}
              >
                恢复默认
              </button>
              <button
                type="button"
                className="hud-btn is-active"
                onClick={() => onSetEditing(false)}
              >
                完成
              </button>
            </div>
            {hiddenControls.length > 0 && (
              <div className="hidden-chips">
                <span>已隐藏：</span>
                {hiddenControls.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="hidden-chip"
                    onClick={() => {
                      setSelectedControl(id);
                      onChangeSettings(
                        updateControlPlacement(settings, settings.activePreset, id, {
                          visible: true,
                        }),
                      );
                    }}
                  >
                    + {CONTROL_LABELS[id]}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
