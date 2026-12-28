import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { SLOT_THEMES } from '@snapbox/protocol';
import {
  getStoredNickname,
  type ControllerSessionState,
  type SnapBoxConnection,
} from '../connection';
import type { ButtonTapWeight } from '../haptics';
import {
  formatBindingShortLabel,
  getBindingXboxColor,
  type CustomButtonSlot,
  type MobileHudProfile,
  type SlotVisualTier,
} from '../mobileLayouts';
import { SwipeCameraEngine } from '../swipeCamera';
import { TouchInputAggregator, computeStickStep, type StickBounds } from '../touchEngine';
import { HudBar } from './HudBar';
import { SlotEditorOverlay } from './SlotEditorOverlay';

interface MobileHudCanvasProps {
  connection: SnapBoxConnection;
  session: ControllerSessionState;
  profile: MobileHudProfile;
  allProfiles: MobileHudProfile[];
  globalOpacity: number;
  deadzone: number;
  sensitivity: number;
  visualRumbleEnabled: boolean;
  editing: boolean;
  onOpenSettings: () => void;
  onSetEditing: (editing: boolean) => void;
  onUpdateProfile: (next: MobileHudProfile) => void;
  onOpenProfileManager: () => void;
  onResetBuiltinProfile: () => void;
}

interface FloatingStickVisual {
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  deflection: number;
  angleDeg: number;
}

interface KnobVisual {
  x: number;
  y: number;
  deflection: number;
  angleDeg: number;
}

interface SwipeHaloVisual {
  x: number;
  y: number;
  speed: number;
  visible: boolean;
}

const IDLE_KNOB: KnobVisual = { x: 0, y: 0, deflection: 0, angleDeg: 0 };
const DRAG_CAMERA_THRESHOLD_PX = 10;

function tierTapWeight(tier: SlotVisualTier): ButtonTapWeight {
  switch (tier) {
    case 'primary':
      return 'heavy';
    case 'mini':
      return 'tick';
    default:
      return 'normal';
  }
}

export function MobileHudCanvas({
  connection,
  session,
  profile,
  allProfiles,
  globalOpacity,
  deadzone,
  sensitivity,
  visualRumbleEnabled,
  editing,
  onOpenSettings,
  onSetEditing,
  onUpdateProfile,
  onOpenProfileManager,
  onResetBuiltinProfile,
}: MobileHudCanvasProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const aggregatorRef = useRef(new TouchInputAggregator());
  const swipeEngineRef = useRef(new SwipeCameraEngine(profile.swipeCamera));
  const stickOriginRef = useRef<{ cx: number; cy: number } | null>(null);
  const stickTouchAnchorRef = useRef<{ cx: number; cy: number } | null>(null);
  const rimLatchedRef = useRef(false);
  const sprintLatchedRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const lastRafMsRef = useRef(0);
  const swipeZoneBoundsRef = useRef<{ left: number; width: number }>({ left: 0, width: 1 });

  // Track active pointer -> slot metadata for press visuals & dragCamera handoff.
  const activeSlotPointersRef = useRef(
    new Map<
      number,
      {
        slotId: string;
        slot: CustomButtonSlot;
        startX: number;
        startY: number;
        cameraClaimed: boolean;
      }
    >(),
  );

  const [nickname, setNickname] = useState(getStoredNickname);
  const [showPortraitTip, setShowPortraitTip] = useState(true);
  const [showSwipeTip, setShowSwipeTip] = useState(true);
  const [pressedSlots, setPressedSlots] = useState<string[]>([]);
  const [latchedSlots, setLatchedSlots] = useState<string[]>([]);
  const [cameraSteeringSlots, setCameraSteeringSlots] = useState<string[]>([]);
  const [lsKnob, setLsKnob] = useState<KnobVisual>(IDLE_KNOB);
  const [floatingStick, setFloatingStick] = useState<FloatingStickVisual | null>(null);
  const [swipeHalo, setSwipeHalo] = useState<SwipeHaloVisual>({
    x: 0,
    y: 0,
    speed: 0,
    visible: false,
  });

  useEffect(() => {
    swipeEngineRef.current.updateConfig(profile.swipeCamera);
  }, [profile.swipeCamera]);

  const stopCameraLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const syncInputState = useCallback(() => {
    connection.sendInput(aggregatorRef.current.getState());
  }, [connection]);

  const syncSlotVisualSets = useCallback(() => {
    const downIds = new Set<string>();
    const steeringIds = new Set<string>();
    for (const info of activeSlotPointersRef.current.values()) {
      downIds.add(info.slotId);
      if (info.cameraClaimed) steeringIds.add(info.slotId);
    }
    setPressedSlots(Array.from(downIds));
    setCameraSteeringSlots(Array.from(steeringIds));
    setLatchedSlots(aggregatorRef.current.getLatchedSlotIds());
  }, []);

  const clearAllInputs = useCallback(() => {
    stopCameraLoop();
    swipeEngineRef.current.reset();
    aggregatorRef.current.resetAll();
    activeSlotPointersRef.current.clear();
    stickOriginRef.current = null;
    stickTouchAnchorRef.current = null;
    rimLatchedRef.current = false;
    sprintLatchedRef.current = false;
    setPressedSlots([]);
    setLatchedSlots([]);
    setCameraSteeringSlots([]);
    setLsKnob(IDLE_KNOB);
    setFloatingStick(null);
    setSwipeHalo((prev) => ({ ...prev, visible: false }));
    connection.sendForceNeutral();
  }, [connection, stopCameraLoop]);

  const ensureCameraLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;
    lastRafMsRef.current = performance.now();
    const tick = (now: number) => {
      const dt = now - lastRafMsRef.current;
      lastRafMsRef.current = now;
      const res = swipeEngineRef.current.tickDecay(now, dt);
      const owner = swipeEngineRef.current.getActivePointerId();
      if (res.active || Math.hypot(res.x, res.y) >= 0.02) {
        if (owner !== null) {
          aggregatorRef.current.setStick(owner, 'right', res.x, res.y);
        } else if (Math.hypot(res.x, res.y) >= 0.02) {
          // Decay tail after lift uses synthetic pointerId -999 until exact zero.
          aggregatorRef.current.setStick(-999, 'right', res.x, res.y);
        }
        syncInputState();
        rafIdRef.current = requestAnimationFrame(tick);
      } else {
        aggregatorRef.current.releasePointer(-999);
        syncInputState();
        rafIdRef.current = null;
      }
    };
    rafIdRef.current = requestAnimationFrame(tick);
  }, [syncInputState]);

  useEffect(() => {
    if (editing) clearAllInputs();
  }, [editing, clearAllInputs]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) clearAllInputs();
    };
    const onBlur = () => clearAllInputs();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    return () => {
      stopCameraLoop();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
    };
  }, [clearAllInputs, stopCameraLoop]);

  // Left stick update (supports fixed, floating, origin-follow leash, and outerRimSprintL3)
  const leftStick = profile.leftStick;
  const leftRadius = leftStick.travel * leftStick.scale;

  const updateLeftStick = (pointerId: number, clientX: number, clientY: number, followOrigin: boolean) => {
    const origin = stickOriginRef.current;
    if (!origin) return;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    let bounds: StickBounds | undefined;
    if (followOrigin && canvasRect) {
      const margin = Math.min(leftRadius, 48) + 6;
      bounds = {
        minX: canvasRect.left + margin,
        maxX: canvasRect.left + canvasRect.width * ((leftStick.zoneWidthPct + 6) / 100),
        minY: canvasRect.top + margin,
        maxY: canvasRect.bottom - margin,
      };
    }

    const step = computeStickStep({
      pointerX: clientX,
      pointerY: clientY,
      originX: origin.cx,
      originY: origin.cy,
      radius: leftRadius,
      deadzone,
      sensitivity,
      followOrigin,
      bounds,
      anchorX: followOrigin ? stickTouchAnchorRef.current?.cx : undefined,
      anchorY: followOrigin ? stickTouchAnchorRef.current?.cy : undefined,
      maxFollowDrift: followOrigin ? 24 : undefined,
    });

    if (!aggregatorRef.current.setStick(pointerId, 'left', step.x, step.y)) return;
    if (followOrigin) {
      stickOriginRef.current = { cx: step.originX, cy: step.originY };
    }

    // Rim bump & optional outerRimSprintL3 hysteresis (>=0.96 on, <0.85 off)
    if (step.hitRim && !rimLatchedRef.current) {
      rimLatchedRef.current = true;
      connection.triggerButtonTap('tick');
    } else if (step.deflection < 0.78) {
      rimLatchedRef.current = false;
    }

    if (leftStick.outerRimSprintL3) {
      if (step.deflection >= 0.96 && !sprintLatchedRef.current) {
        sprintLatchedRef.current = true;
        aggregatorRef.current.setRimSprint(true);
      } else if (step.deflection < 0.85 && sprintLatchedRef.current) {
        sprintLatchedRef.current = false;
        aggregatorRef.current.setRimSprint(false);
      }
    } else if (sprintLatchedRef.current) {
      sprintLatchedRef.current = false;
      aggregatorRef.current.setRimSprint(false);
    }

    const placementScale = leftStick.scale;
    const knobLocalX = step.knobX / placementScale;
    const knobLocalY = step.knobY / placementScale;
    const angleDeg = (Math.atan2(step.knobY, step.knobX) * 180) / Math.PI + 90;

    setLsKnob({ x: knobLocalX, y: knobLocalY, deflection: step.deflection, angleDeg });
    if (leftStick.mode === 'floating' && canvasRect) {
      setFloatingStick({
        originX: step.originX - canvasRect.left,
        originY: step.originY - canvasRect.top,
        knobX: knobLocalX,
        knobY: knobLocalY,
        deflection: step.deflection,
        angleDeg,
      });
    }
    syncInputState();
  };

  const releaseLeftStick = (pointerId: number) => {
    if (aggregatorRef.current.getStickOwner('left') !== pointerId) return;
    stickOriginRef.current = null;
    stickTouchAnchorRef.current = null;
    rimLatchedRef.current = false;
    sprintLatchedRef.current = false;
    aggregatorRef.current.setRimSprint(false);
    aggregatorRef.current.releasePointer(pointerId);
    setFloatingStick(null);
    setLsKnob(IDLE_KNOB);
    syncInputState();
  };

  const onFloatingDown = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || leftStick.mode !== 'floating') return;
    if (aggregatorRef.current.hasStickOwner('left')) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickOriginRef.current = { cx: e.clientX, cy: e.clientY };
    stickTouchAnchorRef.current = { cx: e.clientX, cy: e.clientY };
    rimLatchedRef.current = false;
    setFloatingStick({
      originX: e.clientX - rect.left,
      originY: e.clientY - rect.top,
      knobX: 0,
      knobY: 0,
      deflection: 0,
      angleDeg: 0,
    });
    aggregatorRef.current.setStick(e.pointerId, 'left', 0, 0);
    syncInputState();
  };

  const onFloatingMove = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || aggregatorRef.current.getStickOwner('left') !== e.pointerId) return;
    e.preventDefault();
    updateLeftStick(e.pointerId, e.clientX, e.clientY, leftStick.floatingFollow);
  };

  const onFloatingUp = (e: PointerEvent<HTMLDivElement>) => {
    if (editing) return;
    e.preventDefault();
    releaseLeftStick(e.pointerId);
  };

  const onFixedStickDown = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || aggregatorRef.current.hasStickOwner('left')) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    stickOriginRef.current = {
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
    stickTouchAnchorRef.current = null;
    rimLatchedRef.current = false;
    updateLeftStick(e.pointerId, e.clientX, e.clientY, false);
  };

  const onFixedStickMove = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || aggregatorRef.current.getStickOwner('left') !== e.pointerId) return;
    e.preventDefault();
    updateLeftStick(e.pointerId, e.clientX, e.clientY, false);
  };

  const onFixedStickUp = (e: PointerEvent<HTMLDivElement>) => {
    if (editing) return;
    e.preventDefault();
    releaseLeftStick(e.pointerId);
  };

  // Right blank-area swipe camera handlers
  const onSwipeDown = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || !profile.swipeCamera.enabled) return;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const zoneRect = e.currentTarget.getBoundingClientRect();
    if (!canvasRect) return;
    swipeZoneBoundsRef.current = { left: zoneRect.left, width: zoneRect.width };

    const ok = swipeEngineRef.current.beginPointer(
      e.pointerId,
      e.clientX - zoneRect.left,
      e.clientY - zoneRect.top,
      performance.now(),
      zoneRect.width,
    );
    if (!ok) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (profile.swipeCamera.showSwipeHalo) {
      setSwipeHalo({
        x: e.clientX - canvasRect.left,
        y: e.clientY - canvasRect.top,
        speed: 0,
        visible: true,
      });
    }
    ensureCameraLoop();
  };

  const onSwipeMove = (e: PointerEvent<HTMLDivElement>) => {
    if (editing || swipeEngineRef.current.getActivePointerId() !== e.pointerId) return;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!canvasRect) return;
    e.preventDefault();
    const bounds = swipeZoneBoundsRef.current;
    const vec = swipeEngineRef.current.movePointer(
      e.pointerId,
      e.clientX - bounds.left,
      e.clientY - canvasRect.top,
      performance.now(),
      bounds.width,
    );
    if (!vec) return;
    if (showSwipeTip && Math.hypot(vec.x, vec.y) > 0.08) {
      setShowSwipeTip(false);
    }
    aggregatorRef.current.setStick(e.pointerId, 'right', vec.x, vec.y);
    if (profile.swipeCamera.showSwipeHalo) {
      setSwipeHalo({
        x: e.clientX - canvasRect.left,
        y: e.clientY - canvasRect.top,
        speed: Math.min(1, Math.hypot(vec.x, vec.y)),
        visible: true,
      });
    }
    syncInputState();
  };

  const onSwipeUp = (e: PointerEvent<HTMLDivElement>) => {
    if (editing) return;
    const ended = swipeEngineRef.current.endPointer(e.pointerId);
    if (ended === null) return;
    e.preventDefault();
    aggregatorRef.current.releasePointer(e.pointerId);
    setSwipeHalo((prev) => ({ ...prev, visible: false }));
    syncInputState();
  };

  // Independent button slot handlers (supports combo, toggle, and dragCamera)
  const onSlotDown = (slot: CustomButtonSlot) => (e: PointerEvent<HTMLButtonElement>) => {
    if (editing) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    activeSlotPointersRef.current.set(e.pointerId, {
      slotId: slot.id,
      slot,
      startX: e.clientX,
      startY: e.clientY,
      cameraClaimed: false,
    });

    if (slot.toggle) {
      if (slot.dragCamera) {
        // Hold immediately while dragging; resolve toggle on release if tap didn't drag.
        aggregatorRef.current.setBinding(e.pointerId, slot.binding);
      } else {
        aggregatorRef.current.toggleSlotLatch(slot.id, slot.binding);
        connection.triggerButtonTap('tick');
      }
    } else {
      aggregatorRef.current.setBinding(e.pointerId, slot.binding);
      connection.triggerButtonTap(tierTapWeight(slot.tier));
    }

    syncSlotVisualSets();
    syncInputState();
  };

  const onSlotMove = (slot: CustomButtonSlot) => (e: PointerEvent<HTMLButtonElement>) => {
    if (editing || !slot.dragCamera) return;
    const info = activeSlotPointersRef.current.get(e.pointerId);
    if (!info) return;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!canvasRect) return;

    if (!info.cameraClaimed) {
      const dist = Math.hypot(e.clientX - info.startX, e.clientY - info.startY);
      if (dist < DRAG_CAMERA_THRESHOLD_PX) return;
      if (swipeEngineRef.current.getActivePointerId() !== null) return;

      const claimed = swipeEngineRef.current.beginPointer(
        e.pointerId,
        e.clientX - canvasRect.left,
        e.clientY - canvasRect.top,
        performance.now(),
        canvasRect.width,
      );
      if (!claimed) return;
      info.cameraClaimed = true;
      ensureCameraLoop();
      syncSlotVisualSets();
    }

    e.preventDefault();
    const vec = swipeEngineRef.current.movePointer(
      e.pointerId,
      e.clientX - canvasRect.left,
      e.clientY - canvasRect.top,
      performance.now(),
      canvasRect.width,
    );
    if (!vec) return;
    aggregatorRef.current.setStick(e.pointerId, 'right', vec.x, vec.y);
    if (profile.swipeCamera.showSwipeHalo) {
      setSwipeHalo({
        x: e.clientX - canvasRect.left,
        y: e.clientY - canvasRect.top,
        speed: Math.min(1, Math.hypot(vec.x, vec.y)),
        visible: true,
      });
    }
    syncInputState();
  };

  const onSlotUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (editing) return;
    e.preventDefault();
    e.stopPropagation();
    const info = activeSlotPointersRef.current.get(e.pointerId);
    activeSlotPointersRef.current.delete(e.pointerId);

    if (info?.cameraClaimed) {
      swipeEngineRef.current.endPointer(e.pointerId);
      setSwipeHalo((prev) => ({ ...prev, visible: false }));
    } else if (info?.slot.toggle && info.slot.dragCamera) {
      // Only toggle latch on crisp tap (< drag threshold) when both flags are enabled.
      aggregatorRef.current.toggleSlotLatch(info.slot.id, info.slot.binding);
      connection.triggerButtonTap('tick');
    }

    aggregatorRef.current.releasePointer(e.pointerId);
    syncSlotVisualSets();
    syncInputState();
  };

  const theme = session.slot !== null ? SLOT_THEMES[session.slot] : SLOT_THEMES[0];
  const rumbleStrength = visualRumbleEnabled
    ? Math.max(session.rumble.largeMotor, session.rumble.smallMotor) / 255
    : 0;
  const deadzonePct = Math.round(Math.max(4, deadzone * 100));

  const renderStickVisual = (knob: KnobVisual) => (
    <div
      className={`stick-pad ${knob.deflection > 0.08 ? 'is-active' : ''}`}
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

  const renderSlotContent = (slot: CustomButtonSlot) => {
    const keyLabel = formatBindingShortLabel(slot.binding);
    const semLabel = slot.label;
    if (profile.labelMode === 'xbox_only') {
      return <span className="slot-key-main">{keyLabel}</span>;
    }
    if (profile.labelMode === 'label_only') {
      return <span className="slot-key-main">{semLabel ?? keyLabel}</span>;
    }
    return (
      <span className="slot-label-dual">
        <strong className="slot-key-main">{keyLabel}</strong>
        {semLabel && <small className="slot-key-sub">{semLabel}</small>}
      </span>
    );
  };

  return (
    <div
      className={`gamepad-root ${editing ? 'mode-editing' : ''}`}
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

      <HudBar
        connection={connection}
        session={session}
        nickname={nickname}
        activeLabel={profile.name}
        editing={editing}
        onNicknameChange={setNickname}
        onOpenSettings={onOpenSettings}
        onToggleEdit={() => onSetEditing(!editing)}
      />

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
        {/* Left Half: Floating or Fixed Left Stick capture zone */}
        {!editing && leftStick.mode === 'floating' && (
          <>
            <div
              className="floating-stick-zone"
              style={{
                top: '14%',
                height: '86%',
                width: `${leftStick.zoneWidthPct}%`,
              }}
              onPointerDown={onFloatingDown}
              onPointerMove={onFloatingMove}
              onPointerUp={onFloatingUp}
              onPointerCancel={onFloatingUp}
              aria-label="浮动左摇杆区域"
            >
              {!floatingStick && (
                <span className="floating-hint">左侧任意按下移动</span>
              )}
            </div>
            {/* Visual rings stay direct children of .gamepad-canvas for 1:1 coordinate lock */}
            {!floatingStick && (
              <div
                className="floating-ghost"
                style={{
                  left: `${leftStick.anchorX}%`,
                  top: `${leftStick.anchorY}%`,
                  transform: `translate(-50%, -50%) scale(${leftStick.scale})`,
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
                  transform: `translate(-50%, -50%) scale(${leftStick.scale})`,
                  opacity: globalOpacity,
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

        {!editing && leftStick.mode === 'fixed' && (
          <div
            className="ctrl-anchor"
            style={{
              left: `${leftStick.anchorX}%`,
              top: `${leftStick.anchorY}%`,
              transform: `translate(-50%, -50%) scale(${leftStick.scale})`,
              opacity: globalOpacity,
            }}
          >
            <div
              className="stick-hit-zone"
              onPointerDown={onFixedStickDown}
              onPointerMove={onFixedStickMove}
              onPointerUp={onFixedStickUp}
              onPointerCancel={onFixedStickUp}
              aria-label="左摇杆"
            >
              {renderStickVisual(lsKnob)}
            </div>
          </div>
        )}

        {/* Right Half: Blank-area Swipe Camera Zone */}
        {!editing && profile.swipeCamera.enabled && (
          <>
            <div
              className="swipe-camera-zone"
              style={{
                left: `${leftStick.zoneWidthPct}%`,
                width: `${100 - leftStick.zoneWidthPct}%`,
              }}
              onPointerDown={onSwipeDown}
              onPointerMove={onSwipeMove}
              onPointerUp={onSwipeUp}
              onPointerCancel={onSwipeUp}
              aria-label="空白区划屏转视角"
            >
              {showSwipeTip && (
                <div className="swipe-watermark">
                  <span>‹ 滑动空白处转动视角 ›</span>
                </div>
              )}
            </div>
            {profile.swipeCamera.showSwipeHalo && swipeHalo.visible && (
              <div
                className="swipe-halo"
                style={{
                  transform: `translate3d(${swipeHalo.x}px, ${swipeHalo.y}px, 0) translate(-50%, -50%) scale(${1 + swipeHalo.speed * 0.45})`,
                  opacity: Math.min(0.85, globalOpacity * (0.45 + swipeHalo.speed * 0.4)),
                }}
              />
            )}
          </>
        )}

        {/* Play Mode: Independent Button Slots */}
        {!editing &&
          profile.slots
            .filter((s) => s.visible)
            .map((slot) => {
              const isPressed = pressedSlots.includes(slot.id);
              const isLatched = latchedSlots.includes(slot.id);
              const isSteering = cameraSteeringSlots.includes(slot.id);
              const xboxColor =
                slot.accent === 'xbox' ? getBindingXboxColor(slot.binding) : null;
              const slotColor =
                xboxColor ?? (slot.accent === 'player' ? theme.color : '#cbd5e1');

              return (
                <div
                  key={slot.id}
                  className="ctrl-anchor"
                  style={
                    {
                      left: `${slot.x}%`,
                      top: `${slot.y}%`,
                      transform: `translate(-50%, -50%) scale(calc(${slot.scale} * var(--slot-vp-scale, 1)))`,
                      opacity: globalOpacity,
                      '--slot-accent': slotColor,
                    } as CSSProperties
                  }
                >
                  <button
                    type="button"
                    className={[
                      'slot-btn',
                      `tier-${slot.tier}`,
                      isPressed ? 'is-down' : '',
                      isLatched ? 'is-latched' : '',
                      slot.dragCamera ? 'has-drag-camera' : '',
                      isSteering ? 'is-steering' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onPointerDown={onSlotDown(slot)}
                    onPointerMove={onSlotMove(slot)}
                    onPointerUp={onSlotUp}
                    onPointerCancel={onSlotUp}
                  >
                    {renderSlotContent(slot)}
                    {isLatched && <span className="latch-dot" aria-hidden="true" />}
                  </button>
                </div>
              );
            })}

        {/* Full-featured Visual Layout Editor Overlay */}
        {editing && (
          <SlotEditorOverlay
            canvasRef={canvasRef}
            profile={profile}
            allProfiles={allProfiles}
            themeColor={theme.color}
            onUpdateProfile={onUpdateProfile}
            onOpenProfileManager={onOpenProfileManager}
            onResetBuiltinProfile={onResetBuiltinProfile}
            onDone={() => onSetEditing(false)}
          />
        )}
      </div>
    </div>
  );
}
