import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import {
  ButtonMask,
  SLOT_THEMES,
  normalizeAxisToI16,
  normalizeTriggerToU8,
} from '@snapbox/protocol';
import {
  getStoredNickname,
  type ControllerSessionState,
  type SnapBoxConnection,
} from '../connection';

interface BasicGamepadProps {
  connection: SnapBoxConnection;
  session: ControllerSessionState;
}

interface StickPos {
  x: number;
  y: number;
}

const STICK_RADIUS = 44;

export function BasicGamepad({ connection, session }: BasicGamepadProps) {
  const [nickname, setNickname] = useState(getStoredNickname);
  const [showPortraitTip, setShowPortraitTip] = useState(true);
  const [pressedButtons, setPressedButtons] = useState(0);
  const [ltPressed, setLtPressed] = useState(false);
  const [rtPressed, setRtPressed] = useState(false);
  const [lsPos, setLsPos] = useState<StickPos>({ x: 0, y: 0 });
  const [rsPos, setRsPos] = useState<StickPos>({ x: 0, y: 0 });

  const stateRef = useRef({
    buttons: 0,
    lt: 0,
    rt: 0,
    lx: 0,
    ly: 0,
    rx: 0,
    ry: 0,
  });

  // Track active pointerId per digital button so multi-touch never sticks or cross-fires.
  const buttonPointersRef = useRef(new Map<number, number>());
  const lsPointerRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const rsPointerRef = useRef<{ id: number; cx: number; cy: number } | null>(null);

  const flush = useCallback(() => {
    const s = stateRef.current;
    connection.sendInput({
      buttons: s.buttons,
      lt: s.lt,
      rt: s.rt,
      lx: s.lx,
      ly: s.ly,
      rx: s.rx,
      ry: s.ry,
    });
  }, [connection]);

  const setButtonState = useCallback(
    (mask: number, down: boolean) => {
      const next = down ? stateRef.current.buttons | mask : stateRef.current.buttons & ~mask;
      if (next !== stateRef.current.buttons) {
        stateRef.current.buttons = next;
        setPressedButtons(next);
        flush();
      }
    },
    [flush],
  );

  const handleButtonDown = (mask: number) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    buttonPointersRef.current.set(e.pointerId, mask);
    setButtonState(mask, true);
  };

  const handleButtonUp = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const mask = buttonPointersRef.current.get(e.pointerId);
    if (mask === undefined) return;
    buttonPointersRef.current.delete(e.pointerId);

    // Keep button active only if another pointer still holds the same mask.
    const stillHeld = Array.from(buttonPointersRef.current.values()).includes(mask);
    if (!stillHeld) {
      setButtonState(mask, false);
    }
  };

  const handleTriggerDown = (side: 'lt' | 'rt') => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (side === 'lt') {
      stateRef.current.lt = normalizeTriggerToU8(1);
      setLtPressed(true);
    } else {
      stateRef.current.rt = normalizeTriggerToU8(1);
      setRtPressed(true);
    }
    flush();
  };

  const handleTriggerUp = (side: 'lt' | 'rt') => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (side === 'lt') {
      stateRef.current.lt = 0;
      setLtPressed(false);
    } else {
      stateRef.current.rt = 0;
      setRtPressed(false);
    }
    flush();
  };

  const updateStick = (side: 'ls' | 'rs', clientX: number, clientY: number) => {
    const tracker = side === 'ls' ? lsPointerRef.current : rsPointerRef.current;
    if (!tracker) return;
    let dx = clientX - tracker.cx;
    let dy = clientY - tracker.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    const nx = dx / STICK_RADIUS;
    const ny = -dy / STICK_RADIUS; // Invert screen Y -> stick up positive

    if (side === 'ls') {
      stateRef.current.lx = normalizeAxisToI16(nx);
      stateRef.current.ly = normalizeAxisToI16(ny);
      setLsPos({ x: dx, y: dy });
    } else {
      stateRef.current.rx = normalizeAxisToI16(nx);
      stateRef.current.ry = normalizeAxisToI16(ny);
      setRsPos({ x: dx, y: dy });
    }
    flush();
  };

  const handleStickDown = (side: 'ls' | 'rs') => (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const info = {
      id: e.pointerId,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
    if (side === 'ls') {
      lsPointerRef.current = info;
    } else {
      rsPointerRef.current = info;
    }
    updateStick(side, e.clientX, e.clientY);
  };

  const handleStickMove = (side: 'ls' | 'rs') => (e: PointerEvent<HTMLDivElement>) => {
    const tracker = side === 'ls' ? lsPointerRef.current : rsPointerRef.current;
    if (!tracker || tracker.id !== e.pointerId) return;
    e.preventDefault();
    updateStick(side, e.clientX, e.clientY);
  };

  const handleStickUp = (side: 'ls' | 'rs') => (e: PointerEvent<HTMLDivElement>) => {
    const tracker = side === 'ls' ? lsPointerRef.current : rsPointerRef.current;
    if (!tracker || tracker.id !== e.pointerId) return;
    e.preventDefault();
    if (side === 'ls') {
      lsPointerRef.current = null;
      stateRef.current.lx = 0;
      stateRef.current.ly = 0;
      setLsPos({ x: 0, y: 0 });
    } else {
      rsPointerRef.current = null;
      stateRef.current.rx = 0;
      stateRef.current.ry = 0;
      setRsPos({ x: 0, y: 0 });
    }
    flush();
  };

  // Clear local visual state when hidden or blurred.
  useEffect(() => {
    const resetLocal = () => {
      buttonPointersRef.current.clear();
      lsPointerRef.current = null;
      rsPointerRef.current = null;
      stateRef.current = { buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
      setPressedButtons(0);
      setLtPressed(false);
      setRtPressed(false);
      setLsPos({ x: 0, y: 0 });
      setRsPos({ x: 0, y: 0 });
    };
    const onVis = () => {
      if (document.hidden) resetLocal();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', resetLocal);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', resetLocal);
    };
  }, []);

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const theme = session.slot !== null ? SLOT_THEMES[session.slot] : SLOT_THEMES[0];
  const isPressed = (mask: number) => (pressedButtons & mask) !== 0;
  const rumbleStrength = Math.max(session.rumble.largeMotor, session.rumble.smallMotor) / 255;

  return (
    <div
      className="gamepad-root"
      style={
        {
          '--player-color': theme.color,
          boxShadow:
            rumbleStrength > 0.04
              ? `inset 0 0 ${Math.round(48 * rumbleStrength)}px ${theme.color}`
              : undefined,
        } as CSSProperties
      }
    >
      {showPortraitTip && (
        <div className="portrait-tip">
          <span>横屏握持手机体验更佳</span>
          <button type="button" onClick={() => setShowPortraitTip(false)}>
            知道了
          </button>
        </div>
      )}

      <header className="hud-bar">
        <div className="hud-left">
          <span className="hud-slot">
            {session.slot !== null ? theme.label : '--'}
          </span>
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

      {session.errorMessage && (
        <div className="error-overlay">
          <div className="error-card">
            <p>{session.errorMessage}</p>
            <button type="button" onClick={() => connection.manualReconnect()}>
              重新连接
            </button>
          </div>
        </div>
      )}

      <div className="pad-grid">
        {/* Left column */}
        <section className="pad-side pad-left">
          <div className="shoulder-row">
            <button
              type="button"
              className={`pad-btn shoulder-btn trigger-btn ${ltPressed ? 'is-down' : ''}`}
              onPointerDown={handleTriggerDown('lt')}
              onPointerUp={handleTriggerUp('lt')}
              onPointerCancel={handleTriggerUp('lt')}
            >
              LT
            </button>
            <button
              type="button"
              className={`pad-btn shoulder-btn ${isPressed(ButtonMask.LEFT_SHOULDER) ? 'is-down' : ''}`}
              onPointerDown={handleButtonDown(ButtonMask.LEFT_SHOULDER)}
              onPointerUp={handleButtonUp}
              onPointerCancel={handleButtonUp}
            >
              LB
            </button>
          </div>

          <div className="stick-and-dpad">
            <div
              className="stick-pad"
              onPointerDown={handleStickDown('ls')}
              onPointerMove={handleStickMove('ls')}
              onPointerUp={handleStickUp('ls')}
              onPointerCancel={handleStickUp('ls')}
              aria-label="左摇杆"
            >
              <div
                className="stick-knob"
                style={{ transform: `translate(${lsPos.x}px, ${lsPos.y}px)` }}
              />
            </div>

            <div className="dpad">
              <button
                type="button"
                className={`pad-btn dpad-btn dpad-up ${isPressed(ButtonMask.DPAD_UP) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.DPAD_UP)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
                aria-label="十字键上"
              >
                ▲
              </button>
              <button
                type="button"
                className={`pad-btn dpad-btn dpad-left ${isPressed(ButtonMask.DPAD_LEFT) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.DPAD_LEFT)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
                aria-label="十字键左"
              >
                ◀
              </button>
              <button
                type="button"
                className={`pad-btn dpad-btn dpad-right ${isPressed(ButtonMask.DPAD_RIGHT) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.DPAD_RIGHT)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
                aria-label="十字键右"
              >
                ▶
              </button>
              <button
                type="button"
                className={`pad-btn dpad-btn dpad-down ${isPressed(ButtonMask.DPAD_DOWN) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.DPAD_DOWN)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
                aria-label="十字键下"
              >
                ▼
              </button>
            </div>

            <button
              type="button"
              className={`pad-btn thumb-btn ${isPressed(ButtonMask.LEFT_THUMB) ? 'is-down' : ''}`}
              onPointerDown={handleButtonDown(ButtonMask.LEFT_THUMB)}
              onPointerUp={handleButtonUp}
              onPointerCancel={handleButtonUp}
            >
              L3
            </button>
          </div>
        </section>

        {/* Center system buttons */}
        <section className="pad-center">
          <button
            type="button"
            className={`pad-btn sys-btn ${isPressed(ButtonMask.GUIDE) ? 'is-down' : ''}`}
            onPointerDown={handleButtonDown(ButtonMask.GUIDE)}
            onPointerUp={handleButtonUp}
            onPointerCancel={handleButtonUp}
            aria-label="Xbox 键"
          >
            X
          </button>
          <div className="sys-row">
            <button
              type="button"
              className={`pad-btn mini-btn ${isPressed(ButtonMask.BACK) ? 'is-down' : ''}`}
              onPointerDown={handleButtonDown(ButtonMask.BACK)}
              onPointerUp={handleButtonUp}
              onPointerCancel={handleButtonUp}
              aria-label="View / Back"
            >
              ⧉
            </button>
            <button
              type="button"
              className={`pad-btn mini-btn ${isPressed(ButtonMask.START) ? 'is-down' : ''}`}
              onPointerDown={handleButtonDown(ButtonMask.START)}
              onPointerUp={handleButtonUp}
              onPointerCancel={handleButtonUp}
              aria-label="Menu / Start"
            >
              ☰
            </button>
          </div>
        </section>

        {/* Right column */}
        <section className="pad-side pad-right">
          <div className="shoulder-row">
            <button
              type="button"
              className={`pad-btn shoulder-btn ${isPressed(ButtonMask.RIGHT_SHOULDER) ? 'is-down' : ''}`}
              onPointerDown={handleButtonDown(ButtonMask.RIGHT_SHOULDER)}
              onPointerUp={handleButtonUp}
              onPointerCancel={handleButtonUp}
            >
              RB
            </button>
            <button
              type="button"
              className={`pad-btn shoulder-btn trigger-btn ${rtPressed ? 'is-down' : ''}`}
              onPointerDown={handleTriggerDown('rt')}
              onPointerUp={handleTriggerUp('rt')}
              onPointerCancel={handleTriggerUp('rt')}
            >
              RT
            </button>
          </div>

          <div className="abxy-and-stick">
            <div className="abxy-diamond">
              <button
                type="button"
                className={`pad-btn face-btn btn-y ${isPressed(ButtonMask.Y) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.Y)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
              >
                Y
              </button>
              <button
                type="button"
                className={`pad-btn face-btn btn-x ${isPressed(ButtonMask.X) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.X)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
              >
                X
              </button>
              <button
                type="button"
                className={`pad-btn face-btn btn-b ${isPressed(ButtonMask.B) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.B)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
              >
                B
              </button>
              <button
                type="button"
                className={`pad-btn face-btn btn-a ${isPressed(ButtonMask.A) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.A)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
              >
                A
              </button>
            </div>

            <div className="right-lower">
              <div
                className="stick-pad stick-pad-sm"
                onPointerDown={handleStickDown('rs')}
                onPointerMove={handleStickMove('rs')}
                onPointerUp={handleStickUp('rs')}
                onPointerCancel={handleStickUp('rs')}
                aria-label="右摇杆"
              >
                <div
                  className="stick-knob"
                  style={{ transform: `translate(${rsPos.x}px, ${rsPos.y}px)` }}
                />
              </div>
              <button
                type="button"
                className={`pad-btn thumb-btn ${isPressed(ButtonMask.RIGHT_THUMB) ? 'is-down' : ''}`}
                onPointerDown={handleButtonDown(ButtonMask.RIGHT_THUMB)}
                onPointerUp={handleButtonUp}
                onPointerCancel={handleButtonUp}
              >
                R3
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
