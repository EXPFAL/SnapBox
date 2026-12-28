import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

export interface TouchSafeSliderProps {
  id?: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (next: number) => void;
  ariaLabel?: string;
  compact?: boolean;
}

export type SliderGestureDecision = 'pending' | 'drag' | 'scroll';

function getStepDecimals(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const s = String(step);
  const expIdx = s.indexOf('e-');
  if (expIdx >= 0) {
    return Number(s.slice(expIdx + 2)) || 0;
  }
  const dotIdx = s.indexOf('.');
  return dotIdx >= 0 ? s.length - dotIdx - 1 : 0;
}

/**
 * Clamp and snap a raw slider value to the nearest step without floating-point drift.
 */
export function snapSliderValue(raw: number, min: number, max: number, step: number): number {
  if (!Number.isFinite(raw)) return min;
  const clamped = Math.max(min, Math.min(max, raw));
  const safeStep = Number.isFinite(step) && step > 0 ? step : 1;
  const snapped = min + Math.round((clamped - min) / safeStep) * safeStep;
  const decimals = getStepDecimals(safeStep);
  const rounded = decimals > 0 ? Number(snapped.toFixed(decimals)) : Math.round(snapped);
  return Math.max(min, Math.min(max, rounded));
}

/**
 * Classify touch movement on a slider track so vertical drawer scrolling
 * never accidentally hijacks or changes the slider value.
 */
export function decideSliderGesture(
  dx: number,
  dy: number,
  startedOnThumb: boolean,
): SliderGestureDecision {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absY >= 6 && absY >= absX) {
    return 'scroll';
  }
  if ((startedOnThumb && absX >= 4) || (absX >= 10 && absX > absY * 1.4)) {
    return 'drag';
  }
  return 'pending';
}

interface ActiveGesture {
  pointerId: number;
  startX: number;
  startY: number;
  startedOnThumb: boolean;
  mode: SliderGestureDecision;
}

const THUMB_HIT_RADIUS_PX = 20;

export function TouchSafeSlider({
  id,
  min,
  max,
  step,
  value,
  onChange,
  ariaLabel,
  compact = false,
}: TouchSafeSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<ActiveGesture | null>(null);
  const [dragging, setDragging] = useState(false);

  const span = max - min;
  const pct = span > 0 ? Math.max(0, Math.min(100, ((value - min) / span) * 100)) : 0;

  const commitFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el || span <= 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (clientX - rect.left) / rect.width;
    const next = snapSliderValue(min + ratio * span, min, max, step);
    if (next !== value) {
      onChange(next);
    }
  };

  const stepBy = (dir: -1 | 1) => {
    const next = snapSliderValue(value + dir * step, min, max, step);
    if (next !== value) {
      onChange(next);
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      gestureRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startedOnThumb: true,
        mode: 'drag',
      };
      setDragging(true);
      commitFromClientX(e.clientX);
      return;
    }

    // Touch/pen: defer deciding between vertical scroll and horizontal drag.
    // Never mutate value or call preventDefault() on pointerdown.
    const rect = e.currentTarget.getBoundingClientRect();
    const thumbX = rect.left + (pct / 100) * rect.width;
    const startedOnThumb = Math.abs(e.clientX - thumbX) <= THUMB_HIT_RADIUS_PX;
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startedOnThumb,
      mode: 'pending',
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    if (gesture.mode === 'scroll') return;

    if (gesture.mode === 'pending') {
      const decision = decideSliderGesture(
        e.clientX - gesture.startX,
        e.clientY - gesture.startY,
        gesture.startedOnThumb,
      );
      if (decision === 'scroll') {
        gesture.mode = 'scroll';
        return;
      }
      if (decision === 'pending') {
        return;
      }
      gesture.mode = 'drag';
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable in synthetic tests.
      }
      setDragging(true);
    }

    e.preventDefault();
    commitFromClientX(e.clientX);
  };

  const endGesture = (e: PointerEvent<HTMLDivElement>) => {
    if (gestureRef.current?.pointerId !== e.pointerId) return;
    gestureRef.current = null;
    setDragging(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      stepBy(-1);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  return (
    <div className={`touch-slider ${compact ? 'is-compact' : ''} ${dragging ? 'is-dragging' : ''}`}>
      {!compact && (
        <button
          type="button"
          className="touch-slider-step"
          onClick={() => stepBy(-1)}
          disabled={value <= min}
          aria-label={ariaLabel ? `${ariaLabel} 减小` : '减小'}
        >
          −
        </button>
      )}
      <div
        ref={trackRef}
        id={id}
        role="slider"
        tabIndex={0}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-label={ariaLabel}
        className="touch-slider-track"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        onKeyDown={handleKeyDown}
      >
        <div className="touch-slider-rail">
          <div className="touch-slider-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="touch-slider-thumb" style={{ left: `${pct}%` }} />
      </div>
      {!compact && (
        <button
          type="button"
          className="touch-slider-step"
          onClick={() => stepBy(1)}
          disabled={value >= max}
          aria-label={ariaLabel ? `${ariaLabel} 增大` : '增大'}
        >
          +
        </button>
      )}
    </div>
  );
}
