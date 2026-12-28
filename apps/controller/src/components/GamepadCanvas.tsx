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
import {
  TouchInputAggregator,
  computeStickStep,
  resolveDpad8Way,
  type StickBounds,
  type StickSide,
} from '../touchEngine';
import { HudBar } from './HudBar';
import { TouchSafeSlider } from './TouchSafeSlider';

interface GamepadCanvasProps {
  connection: SnapBoxConnection;
  session: ControllerSessionState;
  settings: ControllerSettings;
  displayName: string;
  buttonScale: number;
  uiOverlayBlocked: boolean;
  editing: boolean;
  trialActive: boolean;
  onOpenGamePicker: () => void;
  onOpenFeelSettings: () => void;
  onEnterEditMode: () => void;
  onToggleTrial: (trial: boolean) => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onChangeSettings: (next: ControllerSettings) => void;
}

interface FloatingStickState {
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  deflection: number;
  angleDeg: number;
  radius: number;
}

interface KnobVisual {
  x: number;
  y: number;
  deflection: number;
  angleDeg: number;
}

const DPAD_DEAD_RADIUS = 14;
const IDLE_KNOB: KnobVisual = { x: 0, y: 0, deflection: 0, angleDeg: 0 };

export function GamepadCanvas({
  connection,
  session,
  settings,
  displayName,
  buttonScale,
  uiOverlayBlocked,
  editing,
  trialActive,
  onOpenGamePicker,
  onOpenFeelSettings,
  onEnterEditMode,
  onToggleTrial,
  onCancelEdit,
  onSaveEdit,
  onChangeSettings,
}: GamepadCanvasProps) {
  const isEditingView = editing && !trialActive;
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const aggregatorRef = useRef(new TouchInputAggregator());
  const stickOriginsRef = useRef<Record<StickSide, { cx: number; cy: number } | null>>({
    left: null,
    right: null,
  });
  const stickTouchAnchorRef = useRef<{ cx: number; cy: number } | null>(null);
  const rimLatchedRef = useRef<Record<StickSide, boolean>>({
    left: false,
    right: false,
  });
  const lastDpadMaskRef = useRef<number>(0);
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
  const [lsKnob, setLsKnob] = useState<KnobVisual>(IDLE_KNOB);
  const [rsKnob, setRsKnob] = useState<KnobVisual>(IDLE_KNOB);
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
    stickTouchAnchorRef.current = null;
    rimLatchedRef.current = { left: false, right: false };
    lastDpadMaskRef.current = 0;
    setVisualButtons(0);
    setVisualLt(0);
    setVisualRt(0);
    setLsKnob(IDLE_KNOB);
    setRsKnob(IDLE_KNOB);
    setFloatingStick(null);
    connection.sendForceNeutral();
  }, [connection]);

  useEffect(() => {
    if (isEditingView || uiOverlayBlocked) {
      clearAllInputs();
    }
  }, [isEditingView, uiOverlayBlocked, clearAllInputs]);

  useEffect(() => {
    if (session.phase !== 'connected') {
      clearAllInputs();
    }
  }, [session.phase, clearAllInputs]);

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
    if (!isEditingView) return;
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
    if (!isEditingView || !drag || drag.pointerId !== e.pointerId) return;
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

  // Digital buttons with crisp Android tactile click
  const onBtnDown = (mask: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    aggregatorRef.current.setButton(e.pointerId, mask);
    connection.triggerButtonTap('normal');
    syncVisualAndSend();
  };

  const onBtnUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    e.stopPropagation();
    if (aggregatorRef.current.releasePointer(e.pointerId)) {
      syncVisualAndSend();
    }
  };

  // Triggers (LT/RT) with slightly heavier tactile tap
  const onTriggerDown = (side: 'left' | 'right') => (e: PointerEvent<HTMLButtonElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    aggregatorRef.current.setTrigger(e.pointerId, side, 1);
    connection.triggerButtonTap('heavy');
    syncVisualAndSend();
  };

  const onTriggerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    e.stopPropagation();
    if (aggregatorRef.current.releasePointer(e.pointerId)) {
      syncVisualAndSend();
    }
  };

  // 8-Way Sliding D-Pad with rising-edge directional tick
  const applyDpadFromPointer = (el: HTMLElement, pointerId: number, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const mask = resolveDpad8Way(dx, dy, DPAD_DEAD_RADIUS);
    if (mask !== lastDpadMaskRef.current && mask !== 0) {
      connection.triggerButtonTap('tick');
    }
    lastDpadMaskRef.current = mask;
    aggregatorRef.current.setDpad(pointerId, mask);
    syncVisualAndSend();
  };

  const onDpadDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    applyDpadFromPointer(e.currentTarget, e.pointerId, e.clientX, e.clientY);
  };

  const onDpadMove = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    e.preventDefault();
    applyDpadFromPointer(e.currentTarget, e.pointerId, e.clientX, e.clientY);
  };

  const onDpadUp = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    lastDpadMaskRef.current = 0;
    if (aggregatorRef.current.releasePointer(e.pointerId)) {
      syncVisualAndSend();
    }
  };

  // Scale-aware stick radii
  const leftRadius = settings.stickTravel * layout.left_stick.scale;
  const rightRadius = Math.max(34, (settings.stickTravel - 6) * layout.right_stick.scale);

  // Unified stick update using computeStickStep (handles origin-follow leash + rim haptic tick)
  const updateStickVector = (
    side: StickSide,
    pointerId: number,
    clientX: number,
    clientY: number,
    followOrigin: boolean,
  ) => {
    const origin = stickOriginsRef.current[side];
    if (!origin) return;

    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const radius = side === 'left' ? leftRadius : rightRadius;
    let bounds: StickBounds | undefined;
    if (followOrigin && canvasRect) {
      bounds = {
        minX: canvasRect.left + Math.min(radius, 48) + 6,
        maxX: canvasRect.left + canvasRect.width * 0.52,
        minY: canvasRect.top + Math.min(radius, 48) + 6,
        maxY: canvasRect.bottom - Math.min(radius, 48) - 6,
      };
    }

    const step = computeStickStep({
      pointerX: clientX,
      pointerY: clientY,
      originX: origin.cx,
      originY: origin.cy,
      radius,
      deadzone: settings.deadzone,
      sensitivity: settings.sensitivity,
      followOrigin,
      bounds,
      anchorX: side === 'left' && followOrigin ? stickTouchAnchorRef.current?.cx : undefined,
      anchorY: side === 'left' && followOrigin ? stickTouchAnchorRef.current?.cy : undefined,
      maxFollowDrift: side === 'left' && followOrigin ? 24 : undefined,
    });

    if (!aggregatorRef.current.setStick(pointerId, side, step.x, step.y)) {
      return;
    }

    if (followOrigin) {
      stickOriginsRef.current[side] = { cx: step.originX, cy: step.originY };
    }

    // Subtle rim bump haptic once when pushing stick to edge
    if (step.hitRim && !rimLatchedRef.current[side]) {
      rimLatchedRef.current[side] = true;
      connection.triggerButtonTap('tick');
    } else if (step.deflection < 0.78) {
      rimLatchedRef.current[side] = false;
    }

    // Scale knob CSS offset back into local unscaled element space for both fixed and floating sticks.
    const placementScale = side === 'left' ? layout.left_stick.scale : layout.right_stick.scale;
    const knobLocalX = step.knobX / placementScale;
    const knobLocalY = step.knobY / placementScale;
    const angleDeg = (Math.atan2(step.knobY, step.knobX) * 180) / Math.PI + 90;

    if (side === 'left') {
      setLsKnob({ x: knobLocalX, y: knobLocalY, deflection: step.deflection, angleDeg });
      if (settings.stickMode === 'floating' && canvasRect) {
        setFloatingStick({
          originX: step.originX - canvasRect.left,
          originY: step.originY - canvasRect.top,
          knobX: knobLocalX,
          knobY: knobLocalY,
          deflection: step.deflection,
          angleDeg,
          radius: leftRadius,
        });
      }
    } else {
      setRsKnob({ x: knobLocalX, y: knobLocalY, deflection: step.deflection, angleDeg });
    }
    syncVisualAndSend();
  };

  const onFixedStickDown = (side: StickSide) => (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView) return;
    if (aggregatorRef.current.hasStickOwner(side)) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    stickOriginsRef.current[side] = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
    if (side === 'left') {
      stickTouchAnchorRef.current = null;
    }
    rimLatchedRef.current[side] = false;
    updateStickVector(side, e.pointerId, e.clientX, e.clientY, false);
  };

  const onFixedStickMove = (side: StickSide) => (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || aggregatorRef.current.getStickOwner(side) !== e.pointerId) return;
    e.preventDefault();
    updateStickVector(side, e.pointerId, e.clientX, e.clientY, false);
  };

  const onFixedStickUp = (side: StickSide) => (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || aggregatorRef.current.getStickOwner(side) !== e.pointerId) return;
    e.preventDefault();
    stickOriginsRef.current[side] = null;
    rimLatchedRef.current[side] = false;
    aggregatorRef.current.releasePointer(e.pointerId);
    if (side === 'left') {
      setLsKnob(IDLE_KNOB);
    } else {
      setRsKnob(IDLE_KNOB);
    }
    syncVisualAndSend();
  };

  // Floating left-stick zone with origin-follow leash
  const onFloatingDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || settings.stickMode !== 'floating') return;
    if (aggregatorRef.current.hasStickOwner('left')) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickOriginsRef.current.left = { cx: e.clientX, cy: e.clientY };
    stickTouchAnchorRef.current = { cx: e.clientX, cy: e.clientY };
    rimLatchedRef.current.left = false;
    setFloatingStick({
      originX: e.clientX - rect.left,
      originY: e.clientY - rect.top,
      knobX: 0,
      knobY: 0,
      deflection: 0,
      angleDeg: 0,
      radius: settings.stickTravel,
    });
    aggregatorRef.current.setStick(e.pointerId, 'left', 0, 0);
    syncVisualAndSend();
  };

  const onFloatingMove = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || aggregatorRef.current.getStickOwner('left') !== e.pointerId) return;
    e.preventDefault();
    updateStickVector('left', e.pointerId, e.clientX, e.clientY, settings.floatingFollow);
  };

  const onFloatingUp = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || aggregatorRef.current.getStickOwner('left') !== e.pointerId) return;
    e.preventDefault();
    stickOriginsRef.current.left = null;
    stickTouchAnchorRef.current = null;
    rimLatchedRef.current.left = false;
    aggregatorRef.current.releasePointer(e.pointerId);
    setFloatingStick(null);
    setLsKnob(IDLE_KNOB);
    syncVisualAndSend();
  };

  const wrapStyle = (id: ControlId): CSSProperties => {
    const p = layout[id];
    const effectiveScale = id === 'left_stick' || id === 'right_stick' ? p.scale : p.scale * buttonScale;
    return {
      left: `${p.x}%`,
      top: `${p.y}%`,
      transform: `translate(-50%, -50%) scale(${effectiveScale})`,
      opacity: isEditingView ? (p.visible ? 1 : 0.3) : settings.globalOpacity,
    };
  };

  const renderControlShell = (id: ControlId, content: React.ReactNode) => {
    const p = layout[id];
    if (!p.visible && !isEditingView) return null;
    if (id === 'left_stick' && settings.stickMode === 'floating' && !isEditingView) return null;

    return (
      <div
        key={id}
        className={`ctrl-anchor ${isEditingView ? 'is-editing' : ''} ${isEditingView && selectedControl === id ? 'is-selected' : ''}`}
        style={wrapStyle(id)}
        onPointerDown={handleEditPointerDown(id)}
        onPointerMove={handleEditPointerMove}
        onPointerUp={handleEditPointerUp}
        onPointerCancel={handleEditPointerUp}
      >
        {content}
        {isEditingView && <span className="edit-tag">{CONTROL_LABELS[id]}</span>}
      </div>
    );
  };

  const theme = session.slot !== null ? SLOT_THEMES[session.slot] : SLOT_THEMES[0];
  const isDown = (mask: number) => (visualButtons & mask) !== 0;
  const rumbleStrength = settings.visualRumbleEnabled
    ? Math.max(session.rumble.largeMotor, session.rumble.smallMotor) / 255
    : 0;
  const selectedPlacement = layout[selectedControl];
  const deadzonePct = Math.round(Math.max(4, settings.deadzone * 100));

  const renderStickVisual = (knob: KnobVisual, sizeClass?: string) => (
    <div
      className={`stick-pad ${sizeClass ?? ''} ${knob.deflection > 0.08 ? 'is-active' : ''}`}
      style={
        {
          '--stick-angle': `${knob.angleDeg}deg`,
          '--stick-mag': knob.deflection,
        } as CSSProperties
      }
    >
      <div className="stick-gate-ticks" aria-hidden="true">
        <span className="tick-n" />
        <span className="tick-s" />
        <span className="tick-w" />
        <span className="tick-e" />
      </div>
      <div className="stick-rim-glow" />
      <div
        className="stick-deadzone-ring"
        style={{ width: `${deadzonePct}%`, height: `${deadzonePct}%` }}
      />
      <div
        className="stick-knob"
        style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
      >
        <span className="stick-knob-dish" aria-hidden="true" />
      </div>
    </div>
  );

  return (
    <div
      className={`gamepad-root ${isEditingView ? 'mode-editing' : ''}`}
      style={
        {
          '--player-color': theme.color,
          boxShadow:
            rumbleStrength > 0.04
              ? `inset 0 0 ${Math.round(56 * rumbleStrength)}px ${theme.color}`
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

      {!editing && (
        <HudBar
          connection={connection}
          session={session}
          nickname={nickname}
          activeLabel={displayName || presetMeta.name}
          editing={false}
          onNicknameChange={setNickname}
          onOpenGamePicker={onOpenGamePicker}
          onOpenFeelSettings={onOpenFeelSettings}
          onEnterEditMode={onEnterEditMode}
        />
      )}

      {trialActive && (
        <div className="trial-banner">
          <span>正在试用经典布局 · 请直接操作测试手感</span>
          <div className="trial-banner-actions">
            <button type="button" className="hud-btn" onClick={() => onToggleTrial(false)}>
              继续改键
            </button>
            <button type="button" className="hud-btn" onClick={onCancelEdit}>
              放弃修改
            </button>
            <button type="button" className="hud-btn is-active" onClick={onSaveEdit}>
              保存生效
            </button>
          </div>
        </div>
      )}

      {session.errorMessage && !isEditingView && (
        <div className="error-overlay">
          <div className="error-card">
            <p>{session.errorMessage}</p>
            <button type="button" onClick={() => connection.manualReconnect()}>
              重新连接
            </button>
          </div>
        </div>
      )}

      <div ref={canvasRef} className={`gamepad-canvas ${isEditingView ? 'show-grid' : ''}`}>
        {/* Floating left stick capture zone + canvas-aligned visual rings */}
        {!isEditingView && settings.stickMode === 'floating' && layout.left_stick.visible && (
          <>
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
            </div>
            {!floatingStick && (
              <div
                className="floating-ghost"
                style={{
                  left: `${layout.left_stick.x}%`,
                  top: `${layout.left_stick.y}%`,
                  transform: `translate(-50%, -50%) scale(${layout.left_stick.scale})`,
                }}
              >
                <div className="floating-ghost-knob" />
              </div>
            )}
            {floatingStick && (
              <div
                className="floating-ring-wrap"
                style={{
                  left: `${floatingStick.originX}px`,
                  top: `${floatingStick.originY}px`,
                  transform: `translate(-50%, -50%) scale(${layout.left_stick.scale})`,
                  opacity: settings.globalOpacity,
                }}
              >
                {renderStickVisual({
                  x: floatingStick.knobX,
                  y: floatingStick.knobY,
                  deflection: floatingStick.deflection,
                  angleDeg: floatingStick.angleDeg,
                })}
              </div>
            )}
          </>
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
            <span className="trigger-grip" aria-hidden="true" />
            <span>LT</span>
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
            <span className="trigger-grip" aria-hidden="true" />
            <span>RT</span>
          </button>,
        )}

        {/* Fixed Left Stick with expanded hit zone */}
        {renderControlShell(
          'left_stick',
          <div
            className="stick-hit-zone"
            onPointerDown={onFixedStickDown('left')}
            onPointerMove={onFixedStickMove('left')}
            onPointerUp={onFixedStickUp('left')}
            onPointerCancel={onFixedStickUp('left')}
            aria-label="左摇杆"
          >
            {renderStickVisual(lsKnob)}
          </div>,
        )}

        {/* Right Stick with expanded hit zone */}
        {renderControlShell(
          'right_stick',
          <div
            className="stick-hit-zone stick-hit-zone-sm"
            onPointerDown={onFixedStickDown('right')}
            onPointerMove={onFixedStickMove('right')}
            onPointerUp={onFixedStickUp('right')}
            onPointerCancel={onFixedStickUp('right')}
            aria-label="右摇杆"
          >
            {renderStickVisual(rsKnob, 'stick-pad-sm')}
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
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.6" />
              <path
                d="M7.2 7.2L16.8 16.8M16.8 7.2L7.2 16.8"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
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
        {isEditingView && (
          <div className="editor-bar">
            <div className="editor-row">
              <strong className="editor-selected">{CONTROL_LABELS[selectedControl]}</strong>
              <div className="editor-scale">
                <span>缩放 {selectedPlacement.scale.toFixed(2)}x</span>
                <TouchSafeSlider
                  compact
                  min={0.65}
                  max={1.6}
                  step={0.05}
                  value={selectedPlacement.scale}
                  ariaLabel="控件缩放"
                  onChange={(scale) =>
                    onChangeSettings(
                      updateControlPlacement(settings, settings.activePreset, selectedControl, {
                        scale,
                      }),
                    )
                  }
                />
              </div>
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
                className="hud-btn trial-trigger-btn"
                onClick={() => onToggleTrial(true)}
              >
                ▶ 试用
              </button>
              <button
                type="button"
                className="hud-btn"
                onClick={() => onChangeSettings(resetPresetLayout(settings, settings.activePreset))}
              >
                还原默认
              </button>
              <button type="button" className="hud-btn" onClick={onCancelEdit}>
                取消
              </button>
              <button type="button" className="hud-btn is-active" onClick={onSaveEdit}>
                保存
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
