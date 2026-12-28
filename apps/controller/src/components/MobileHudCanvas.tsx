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
  getEffectiveSlotLatchMode,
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
  displayName: string;
  buttonScale: number;
  cameraSpeedMult: number;
  globalOpacity: number;
  deadzone: number;
  sensitivity: number;
  visualRumbleEnabled: boolean;
  uiOverlayBlocked: boolean;
  editing: boolean;
  trialActive: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onOpenGamePicker: () => void;
  onOpenFeelSettings: () => void;
  onEnterEditMode: () => void;
  onDraftChange: (next: MobileHudProfile, commitHistory: boolean) => void;
  onPushHistory: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleTrial: (trial: boolean) => void;
  onResetDefault: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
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
const TAP_LOCK_MAX_MS = 210;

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
  displayName,
  buttonScale,
  cameraSpeedMult,
  globalOpacity,
  deadzone,
  sensitivity,
  visualRumbleEnabled,
  uiOverlayBlocked,
  editing,
  trialActive,
  canUndo,
  canRedo,
  onOpenGamePicker,
  onOpenFeelSettings,
  onEnterEditMode,
  onDraftChange,
  onPushHistory,
  onUndo,
  onRedo,
  onToggleTrial,
  onResetDefault,
  onCancelEdit,
  onSaveEdit,
}: MobileHudCanvasProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const aggregatorRef = useRef(new TouchInputAggregator());
  const swipeEngineRef = useRef(new SwipeCameraEngine(profile.swipeCamera));
  const stickOriginRef = useRef<{ cx: number; cy: number } | null>(null);
  const stickTouchAnchorRef = useRef<{ cx: number; cy: number } | null>(null);
  const rightStickOriginRef = useRef<{ cx: number; cy: number } | null>(null);
  const rimLatchedRef = useRef(false);
  const sprintLatchedRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const lastRafMsRef = useRef(0);
  const swipeZoneBoundsRef = useRef<{ left: number; width: number }>({ left: 0, width: 1 });

  const activeSlotPointersRef = useRef(
    new Map<
      number,
      {
        slotId: string;
        slot: CustomButtonSlot;
        startX: number;
        startY: number;
        downTimeMs: number;
        wasLatchedOnDown: boolean;
        cameraClaimed: boolean;
      }
    >(),
  );

  const [nickname, setNickname] = useState(getStoredNickname);
  const [showPortraitTip, setShowPortraitTip] = useState(true);
  const [showSwipeTip, setShowSwipeTip] = useState(true);
  const [extraDrawerOpen, setExtraDrawerOpen] = useState(false);
  const [pressedSlots, setPressedSlots] = useState<string[]>([]);
  const [latchedSlots, setLatchedSlots] = useState<string[]>([]);
  const [cameraSteeringSlots, setCameraSteeringSlots] = useState<string[]>([]);
  const [sprintActive, setSprintActive] = useState(false);
  const [lsKnob, setLsKnob] = useState<KnobVisual>(IDLE_KNOB);
  const [rsKnob, setRsKnob] = useState<KnobVisual>(IDLE_KNOB);
  const [floatingStick, setFloatingStick] = useState<FloatingStickVisual | null>(null);
  const [floatingRightStick, setFloatingRightStick] = useState<FloatingStickVisual | null>(null);
  const [swipeHalo, setSwipeHalo] = useState<SwipeHaloVisual>({
    x: 0,
    y: 0,
    speed: 0,
    visible: false,
  });

  const isEditingView = editing && !trialActive;

  useEffect(() => {
    swipeEngineRef.current.updateConfig({
      ...profile.swipeCamera,
      enabled: profile.cameraMode !== 'off',
      sensitivity: Math.min(2.5, Math.max(0.4, profile.swipeCamera.sensitivity * cameraSpeedMult)),
    });
  }, [profile.swipeCamera, profile.cameraMode, cameraSpeedMult]);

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
    rightStickOriginRef.current = null;
    rimLatchedRef.current = false;
    sprintLatchedRef.current = false;
    setPressedSlots([]);
    setLatchedSlots([]);
    setCameraSteeringSlots([]);
    setSprintActive(false);
    setExtraDrawerOpen(false);
    setLsKnob(IDLE_KNOB);
    setRsKnob(IDLE_KNOB);
    setFloatingStick(null);
    setFloatingRightStick(null);
    setSwipeHalo((prev) => ({ ...prev, visible: false }));
    connection.sendForceNeutral();
  }, [connection, stopCameraLoop]);

  const handleReleaseAllLatches = useCallback(() => {
    aggregatorRef.current.clearAllLatches();
    syncSlotVisualSets();
    syncInputState();
  }, [syncInputState, syncSlotVisualSets]);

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

  // Unified input zeroing on overlays, edit transitions, scheme switches, camera mode changes, or disconnects.
  useEffect(() => {
    if (isEditingView || uiOverlayBlocked) {
      clearAllInputs();
    }
  }, [isEditingView, uiOverlayBlocked, clearAllInputs]);

  useEffect(() => {
    clearAllInputs();
  }, [profile.id, profile.cameraMode, clearAllInputs]);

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
      stopCameraLoop();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
    };
  }, [clearAllInputs, stopCameraLoop]);

  const leftStick = profile.leftStick;
  const leftRadius = leftStick.travel * leftStick.scale;

  const updateLeftStick = (
    pointerId: number,
    clientX: number,
    clientY: number,
    followOrigin: boolean,
  ) => {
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

    if (step.hitRim && !rimLatchedRef.current) {
      rimLatchedRef.current = true;
      connection.triggerButtonTap('tick');
    } else if (step.deflection < 0.78) {
      rimLatchedRef.current = false;
    }

    if (leftStick.outerRimSprintL3) {
      if (step.deflection >= 0.96 && !sprintLatchedRef.current) {
        sprintLatchedRef.current = true;
        setSprintActive(true);
        aggregatorRef.current.setRimSprint(true, leftStick.sprintTarget);
      } else if (step.deflection < 0.85 && sprintLatchedRef.current) {
        sprintLatchedRef.current = false;
        setSprintActive(false);
        aggregatorRef.current.setRimSprint(false);
      }
    } else if (sprintLatchedRef.current) {
      sprintLatchedRef.current = false;
      setSprintActive(false);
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
    setSprintActive(false);
    aggregatorRef.current.setRimSprint(false);
    aggregatorRef.current.releasePointer(pointerId);
    setFloatingStick(null);
    setLsKnob(IDLE_KNOB);
    syncInputState();
  };

  const onFloatingDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || leftStick.mode !== 'floating') return;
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
    if (isEditingView || aggregatorRef.current.getStickOwner('left') !== e.pointerId) return;
    e.preventDefault();
    updateLeftStick(e.pointerId, e.clientX, e.clientY, leftStick.floatingFollow);
  };

  const onFloatingUp = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    releaseLeftStick(e.pointerId);
  };

  const onFixedStickDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || aggregatorRef.current.hasStickOwner('left')) return;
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
    if (isEditingView || aggregatorRef.current.getStickOwner('left') !== e.pointerId) return;
    e.preventDefault();
    updateLeftStick(e.pointerId, e.clientX, e.clientY, false);
  };

  const onFixedStickUp = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    releaseLeftStick(e.pointerId);
  };

  // Independent camera zone handlers: swipe mode
  const onSwipeDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || profile.cameraMode !== 'swipe') return;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const zoneRect = e.currentTarget.getBoundingClientRect();
    if (!canvasRect) return;
    swipeZoneBoundsRef.current = { left: zoneRect.left, width: zoneRect.width };

    // Dedicated right-side camera box sits near screen center on its left border, so never allow left-edge hold.
    const ok = swipeEngineRef.current.beginPointer(
      e.pointerId,
      e.clientX - zoneRect.left,
      e.clientY - zoneRect.top,
      performance.now(),
      zoneRect.width,
      false,
    );
    if (!ok) return;
    e.preventDefault();
    e.stopPropagation();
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
    if (isEditingView || swipeEngineRef.current.getActivePointerId() !== e.pointerId) return;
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
    if (isEditingView) return;
    const ended = swipeEngineRef.current.endPointer(e.pointerId);
    if (ended === null) return;
    e.preventDefault();
    aggregatorRef.current.releasePointer(e.pointerId);
    setSwipeHalo((prev) => ({ ...prev, visible: false }));
    syncInputState();
  };

  // Independent camera zone handlers: floating right stick mode
  const onRightStickZoneDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || profile.cameraMode !== 'right_stick') return;
    if (aggregatorRef.current.hasStickOwner('right')) return;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!canvasRect) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    rightStickOriginRef.current = { cx: e.clientX, cy: e.clientY };
    setFloatingRightStick({
      originX: e.clientX - canvasRect.left,
      originY: e.clientY - canvasRect.top,
      knobX: 0,
      knobY: 0,
      deflection: 0,
      angleDeg: 0,
    });
    aggregatorRef.current.setStick(e.pointerId, 'right', 0, 0);
    syncInputState();
  };

  const onRightStickZoneMove = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || aggregatorRef.current.getStickOwner('right') !== e.pointerId) return;
    const origin = rightStickOriginRef.current;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!origin || !canvasRect) return;
    e.preventDefault();
    const radius = Math.max(36, leftStick.travel * 0.85);
    const step = computeStickStep({
      pointerX: e.clientX,
      pointerY: e.clientY,
      originX: origin.cx,
      originY: origin.cy,
      radius,
      deadzone: Math.min(0.15, deadzone),
      sensitivity: Math.max(0.5, sensitivity * cameraSpeedMult),
      followOrigin: false,
    });
    const yOut = profile.swipeCamera.invertY ? -step.y : step.y;
    aggregatorRef.current.setStick(e.pointerId, 'right', step.x, yOut);
    const angleDeg = (Math.atan2(step.knobY, step.knobX) * 180) / Math.PI + 90;
    const nextKnob = { x: step.knobX, y: step.knobY, deflection: step.deflection, angleDeg };
    setRsKnob(nextKnob);
    setFloatingRightStick({
      originX: origin.cx - canvasRect.left,
      originY: origin.cy - canvasRect.top,
      knobX: step.knobX,
      knobY: step.knobY,
      deflection: step.deflection,
      angleDeg,
    });
    syncInputState();
  };

  const onRightStickZoneUp = (e: PointerEvent<HTMLDivElement>) => {
    if (isEditingView || aggregatorRef.current.getStickOwner('right') !== e.pointerId) return;
    e.preventDefault();
    rightStickOriginRef.current = null;
    aggregatorRef.current.releasePointer(e.pointerId);
    setRsKnob(IDLE_KNOB);
    setFloatingRightStick(null);
    syncInputState();
  };

  // Independent button slot handlers (supports combo, toggle, smart tap_lock, and dragCamera)
  const onSlotDown = (slot: CustomButtonSlot) => (e: PointerEvent<HTMLButtonElement>) => {
    if (isEditingView) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const latchMode = getEffectiveSlotLatchMode(slot);
    const wasLatchedOnDown = aggregatorRef.current.isSlotLatched(slot.id);

    activeSlotPointersRef.current.set(e.pointerId, {
      slotId: slot.id,
      slot,
      startX: e.clientX,
      startY: e.clientY,
      downTimeMs: performance.now(),
      wasLatchedOnDown,
      cameraClaimed: false,
    });

    if (latchMode === 'toggle') {
      if (slot.dragCamera) {
        aggregatorRef.current.setBinding(e.pointerId, slot.binding);
      } else {
        aggregatorRef.current.toggleSlotLatch(slot.id, slot.binding);
        connection.triggerButtonTap('tick');
      }
    } else if (latchMode === 'tap_lock') {
      // Output immediately; decide on release whether it was a crisp tap-lock or a normal hold.
      aggregatorRef.current.setBinding(e.pointerId, slot.binding);
      connection.triggerButtonTap(tierTapWeight(slot.tier));
    } else {
      aggregatorRef.current.setBinding(e.pointerId, slot.binding);
      connection.triggerButtonTap(tierTapWeight(slot.tier));
    }

    syncSlotVisualSets();
    syncInputState();
  };

  const onSlotMove = (slot: CustomButtonSlot) => (e: PointerEvent<HTMLButtonElement>) => {
    if (isEditingView || !slot.dragCamera) return;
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
        false,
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
    if (isEditingView) return;
    e.preventDefault();
    e.stopPropagation();
    const info = activeSlotPointersRef.current.get(e.pointerId);
    activeSlotPointersRef.current.delete(e.pointerId);

    if (info) {
      const latchMode = getEffectiveSlotLatchMode(info.slot);
      const heldMs = performance.now() - info.downTimeMs;

      if (info.cameraClaimed) {
        swipeEngineRef.current.endPointer(e.pointerId);
        setSwipeHalo((prev) => ({ ...prev, visible: false }));
      } else if (latchMode === 'toggle' && info.slot.dragCamera) {
        aggregatorRef.current.toggleSlotLatch(info.slot.id, info.slot.binding);
        connection.triggerButtonTap('tick');
      } else if (latchMode === 'tap_lock') {
        if (heldMs < TAP_LOCK_MAX_MS) {
          aggregatorRef.current.setSlotLatch(
            info.slot.id,
            info.wasLatchedOnDown ? null : info.slot.binding,
          );
          connection.triggerButtonTap('tick');
        } else {
          // Long hold behaves as normal grab and releases cleanly on lift.
          aggregatorRef.current.setSlotLatch(info.slot.id, null);
        }
      }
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

  const mainSlots = profile.slots.filter((s) => s.visible && !s.stowed);
  const stowedSlots = profile.slots.filter((s) => s.visible && s.stowed);
  const latchedSlotNames = latchedSlots
    .map((id) => {
      const found = profile.slots.find((s) => s.id === id);
      return found ? found.label || formatBindingShortLabel(found.binding) : id;
    })
    .join(' / ');

  const leftStickTopPct = '22%';
  const leftStickHeightPct = '78%';

  const renderStickVisual = (knob: KnobVisual, showSprintBadge = false, small = false) => (
    <div
      className={`stick-pad ${small ? 'stick-pad-sm' : ''} ${knob.deflection > 0.08 ? 'is-active' : ''} ${showSprintBadge ? 'is-sprinting' : ''}`}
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
      {showSprintBadge && <span className="sprint-badge">奔跑</span>}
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
      className={`gamepad-root ${isEditingView ? 'mode-editing' : ''}`}
      style={
        {
          '--player-color': theme.color,
          '--btn-font-scale': buttonScale > 1.05 ? '1.12' : buttonScale < 0.94 ? '0.92' : '1',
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
          activeLabel={displayName}
          editing={false}
          onNicknameChange={setNickname}
          onOpenGamePicker={onOpenGamePicker}
          onOpenFeelSettings={onOpenFeelSettings}
          onEnterEditMode={onEnterEditMode}
        />
      )}

      {trialActive && (
        <div className="trial-banner">
          <span>正在试用新布局 · 请直接操作测试手感</span>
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
        {/* Top Latch Status Banner (clear all stuck/held toggles in one tap) */}
        {!isEditingView && latchedSlots.length > 0 && (
          <div className="latch-banner">
            <span>持续按住：{latchedSlotNames}</span>
            <button type="button" onClick={handleReleaseAllLatches}>
              松开全部
            </button>
          </div>
        )}

        {/* Stowed extra shoulder buttons pill */}
        {!isEditingView && stowedSlots.length > 0 && (
          <div className="stowed-keys-wrap">
            <button
              type="button"
              className={`stowed-toggle-pill ${extraDrawerOpen ? 'is-open' : ''}`}
              onClick={() => setExtraDrawerOpen((v) => !v)}
            >
              {extraDrawerOpen ? '收起扩展' : '更多键 ▾'}
            </button>
            {extraDrawerOpen && (
              <div className="stowed-keys-pop">
                {stowedSlots.map((slot) => {
                  const isPressed = pressedSlots.includes(slot.id);
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      className={`stowed-key-btn ${isPressed ? 'is-down' : ''}`}
                      onPointerDown={onSlotDown(slot)}
                      onPointerMove={onSlotMove(slot)}
                      onPointerUp={onSlotUp}
                      onPointerCancel={onSlotUp}
                    >
                      {formatBindingShortLabel(slot.binding)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Left Half: Floating or Fixed Left Stick */}
        {!isEditingView && leftStick.mode === 'floating' && (
          <>
            <div
              className="floating-stick-zone"
              style={{
                top: leftStickTopPct,
                height: leftStickHeightPct,
                width: `${leftStick.zoneWidthPct}%`,
              }}
              onPointerDown={onFloatingDown}
              onPointerMove={onFloatingMove}
              onPointerUp={onFloatingUp}
              onPointerCancel={onFloatingUp}
              aria-label="浮动左摇杆区域"
            >
              {!floatingStick && (
                <span className="floating-hint">左侧盲操移动区</span>
              )}
            </div>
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
                {renderStickVisual(
                  {
                    x: floatingStick.knobX,
                    y: floatingStick.knobY,
                    deflection: floatingStick.deflection,
                    angleDeg: floatingStick.angleDeg,
                  },
                  sprintActive,
                )}
              </div>
            )}
          </>
        )}

        {!isEditingView && leftStick.mode === 'fixed' && (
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
              {renderStickVisual(lsKnob, sprintActive)}
            </div>
          </div>
        )}

        {/* Independent Right Camera Zone (swipe pad or floating right stick) */}
        {!isEditingView && profile.cameraMode === 'swipe' && (
          <>
            <div
              className="camera-touch-zone"
              style={{
                left: `${profile.cameraZone.leftPct}%`,
                top: `${profile.cameraZone.topPct}%`,
                width: `${profile.cameraZone.widthPct}%`,
                height: `${profile.cameraZone.heightPct}%`,
              }}
              onPointerDown={onSwipeDown}
              onPointerMove={onSwipeMove}
              onPointerUp={onSwipeUp}
              onPointerCancel={onSwipeUp}
              aria-label="独立划屏视角区"
            >
              <span className="camera-zone-label">
                {showSwipeTip ? '‹ 独立视角区 · 滑动转镜头 ›' : '视角区'}
              </span>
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

        {!isEditingView && profile.cameraMode === 'right_stick' && (
          <>
            <div
              className="camera-touch-zone is-rstick-mode"
              style={{
                left: `${profile.cameraZone.leftPct}%`,
                top: `${profile.cameraZone.topPct}%`,
                width: `${profile.cameraZone.widthPct}%`,
                height: `${profile.cameraZone.heightPct}%`,
              }}
              onPointerDown={onRightStickZoneDown}
              onPointerMove={onRightStickZoneMove}
              onPointerUp={onRightStickZoneUp}
              onPointerCancel={onRightStickZoneUp}
              aria-label="浮动右摇杆视角区"
            >
              {!floatingRightStick && (
                <span className="camera-zone-label">右摇杆视角区 · 按下拖动</span>
              )}
            </div>
            {floatingRightStick && (
              <div
                className="floating-ring-wrap"
                style={{
                  left: `${floatingRightStick.originX}px`,
                  top: `${floatingRightStick.originY}px`,
                  transform: 'translate(-50%, -50%)',
                  opacity: globalOpacity,
                }}
              >
                {renderStickVisual(rsKnob, false, true)}
              </div>
            )}
          </>
        )}

        {/* Play Mode: Blind-zone tiles and circular button slots */}
        {!isEditingView &&
          mainSlots.map((slot) => {
            const isZone = slot.widthPct !== undefined && slot.heightPct !== undefined;
            const isPressed = pressedSlots.includes(slot.id);
            const isLatched = latchedSlots.includes(slot.id);
            const isSteering = cameraSteeringSlots.includes(slot.id);
            const latchMode = getEffectiveSlotLatchMode(slot);
            const xboxColor = slot.accent === 'xbox' ? getBindingXboxColor(slot.binding) : null;
            const slotColor =
              xboxColor ?? (slot.accent === 'player' ? theme.color : '#cbd5e1');

            const anchorStyle: CSSProperties & { '--slot-accent': string } = isZone
              ? {
                  left: `${slot.x}%`,
                  top: `${slot.y}%`,
                  width: `${slot.widthPct! * slot.scale}%`,
                  height: `${slot.heightPct! * slot.scale}%`,
                  transform: 'translate(-50%, -50%)',
                  opacity: globalOpacity,
                  '--slot-accent': slotColor,
                }
              : {
                  left: `${slot.x}%`,
                  top: `${slot.y}%`,
                  transform: `translate(-50%, -50%) scale(calc(${slot.scale * buttonScale} * var(--slot-vp-scale, 1)))`,
                  opacity: globalOpacity,
                  '--slot-accent': slotColor,
                };

            return (
              <div
                key={slot.id}
                className={`ctrl-anchor ${isZone ? 'is-zone-anchor' : ''}`}
                style={anchorStyle}
              >
                <button
                  type="button"
                  className={[
                    isZone ? `blind-zone-btn corner-${slot.cornerStyle ?? 'pill'}` : 'slot-btn',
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
                  {(latchMode === 'tap_lock' || latchMode === 'toggle') && (
                    <span className="latch-mode-hint" aria-hidden="true">
                      {latchMode === 'tap_lock' ? '轻点锁' : '锁定'}
                    </span>
                  )}
                  {isLatched && <span className="latch-dot" aria-hidden="true" />}
                </button>
              </div>
            );
          })}

        {/* Draft Edit Mode Overlay */}
        {isEditingView && (
          <SlotEditorOverlay
            canvasRef={canvasRef}
            profile={profile}
            themeColor={theme.color}
            buttonScale={buttonScale}
            canUndo={canUndo}
            canRedo={canRedo}
            onDraftChange={onDraftChange}
            onPushHistory={onPushHistory}
            onUndo={onUndo}
            onRedo={onRedo}
            onEnterTrial={() => onToggleTrial(true)}
            onResetDefault={onResetDefault}
            onCancel={onCancelEdit}
            onSave={onSaveEdit}
          />
        )}
      </div>
    </div>
  );
}
