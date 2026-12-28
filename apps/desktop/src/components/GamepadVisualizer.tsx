import { ButtonMask } from '@snapbox/protocol';
import type { InputTelemetry, RumbleTelemetry } from '../types';

interface GamepadVisualizerProps {
  input: InputTelemetry;
  rumble: RumbleTelemetry;
  accentColor: string;
  active: boolean;
}

export function GamepadVisualizer({
  input,
  rumble,
  accentColor,
  active,
}: GamepadVisualizerProps) {
  const b = input.buttons;
  const pressed = (mask: number) => (b & mask) !== 0;

  // Map [-32768, 32767] to visual offset in SVG pixels; screen Y is inverted relative to stick Y.
  const lsX = 88 + (input.lx / 32768) * 11;
  const lsY = 82 - (input.ly / 32768) * 11;
  const rsX = 186 + (input.rx / 32768) * 11;
  const rsY = 114 - (input.ry / 32768) * 11;

  const ltPct = Math.round((input.lt / 255) * 100);
  const rtPct = Math.round((input.rt / 255) * 100);
  const rumbleStrength = Math.max(rumble.largeMotor, rumble.smallMotor) / 255;

  const activeFill = accentColor;
  const idleFill = 'rgba(255, 255, 255, 0.09)';
  const idleStroke = 'rgba(255, 255, 255, 0.16)';

  return (
    <div
      className={`visualizer ${active ? 'is-active' : 'is-idle'}`}
      style={{
        boxShadow:
          rumbleStrength > 0.05
            ? `0 0 ${Math.round(18 * rumbleStrength)}px ${accentColor}`
            : undefined,
      }}
    >
      <div className="trigger-bars">
        <div className="trigger-meter">
          <span className="trigger-label">LT</span>
          <div className="trigger-track">
            <div
              className="trigger-fill"
              style={{ width: `${ltPct}%`, background: accentColor }}
            />
          </div>
          <span className="trigger-val">{input.lt}</span>
        </div>
        <div className="trigger-meter">
          <span className="trigger-val">{input.rt}</span>
          <div className="trigger-track">
            <div
              className="trigger-fill trigger-fill-right"
              style={{ width: `${rtPct}%`, background: accentColor }}
            />
          </div>
          <span className="trigger-label">RT</span>
        </div>
      </div>

      <svg viewBox="0 0 320 176" className="gamepad-svg" aria-label="Xbox 手柄实时状态预览">
        {/* Shoulders (LB / RB) */}
        <rect
          x="52"
          y="22"
          width="58"
          height="14"
          rx="7"
          fill={pressed(ButtonMask.LEFT_SHOULDER) ? activeFill : idleFill}
          stroke={idleStroke}
          strokeWidth="1.2"
        />
        <text x="81" y="32" textAnchor="middle" className="svg-label">
          LB
        </text>
        <rect
          x="210"
          y="22"
          width="58"
          height="14"
          rx="7"
          fill={pressed(ButtonMask.RIGHT_SHOULDER) ? activeFill : idleFill}
          stroke={idleStroke}
          strokeWidth="1.2"
        />
        <text x="239" y="32" textAnchor="middle" className="svg-label">
          RB
        </text>

        {/* Controller silhouette */}
        <path
          d="M78 38 H242 C264 38 282 54 289 80 L300 132 C304 150 291 164 275 162 C262 160 250 144 238 134 C228 126 218 124 204 124 H116 C102 124 92 126 82 134 C70 144 58 160 45 162 C29 164 16 150 20 132 L31 80 C38 54 56 38 78 38 Z"
          fill="rgba(13, 17, 23, 0.85)"
          stroke={active ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.09)'}
          strokeWidth="1.6"
        />

        {/* Guide / Xbox Button */}
        <circle
          cx="160"
          cy="60"
          r="11"
          fill={pressed(ButtonMask.GUIDE) ? activeFill : 'rgba(255,255,255,0.08)'}
          stroke={active ? accentColor : 'rgba(255,255,255,0.18)'}
          strokeWidth="1.6"
        />
        <text x="160" y="63.5" textAnchor="middle" className="svg-guide">
          X
        </text>

        {/* Back (View) & Start (Menu) */}
        <rect
          x="126"
          y="76"
          width="18"
          height="10"
          rx="5"
          fill={pressed(ButtonMask.BACK) ? activeFill : idleFill}
          stroke={idleStroke}
          strokeWidth="1"
        />
        <rect
          x="176"
          y="76"
          width="18"
          height="10"
          rx="5"
          fill={pressed(ButtonMask.START) ? activeFill : idleFill}
          stroke={idleStroke}
          strokeWidth="1"
        />

        {/* Left Stick (LS) */}
        <circle cx="88" cy="82" r="22" fill="rgba(255,255,255,0.04)" stroke={idleStroke} />
        <circle
          cx={lsX}
          cy={lsY}
          r="12"
          fill={pressed(ButtonMask.LEFT_THUMB) ? activeFill : 'rgba(148,163,184,0.32)'}
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="1.4"
        />

        {/* D-Pad */}
        <g transform="translate(134 112)">
          <rect
            x="-7"
            y="-21"
            width="14"
            height="14"
            rx="3"
            fill={pressed(ButtonMask.DPAD_UP) ? activeFill : idleFill}
          />
          <rect
            x="-7"
            y="7"
            width="14"
            height="14"
            rx="3"
            fill={pressed(ButtonMask.DPAD_DOWN) ? activeFill : idleFill}
          />
          <rect
            x="-21"
            y="-7"
            width="14"
            height="14"
            rx="3"
            fill={pressed(ButtonMask.DPAD_LEFT) ? activeFill : idleFill}
          />
          <rect
            x="7"
            y="-7"
            width="14"
            height="14"
            rx="3"
            fill={pressed(ButtonMask.DPAD_RIGHT) ? activeFill : idleFill}
          />
          <rect x="-7" y="-7" width="14" height="14" rx="2" fill="rgba(255,255,255,0.06)" />
        </g>

        {/* Right Stick (RS) */}
        <circle cx="186" cy="114" r="20" fill="rgba(255,255,255,0.04)" stroke={idleStroke} />
        <circle
          cx={rsX}
          cy={rsY}
          r="11"
          fill={pressed(ButtonMask.RIGHT_THUMB) ? activeFill : 'rgba(148,163,184,0.32)'}
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="1.4"
        />

        {/* ABXY diamond */}
        <g>
          <circle
            cx="232"
            cy="63"
            r="10"
            fill={pressed(ButtonMask.Y) ? '#facc15' : 'rgba(250,204,21,0.16)'}
            stroke="rgba(250,204,21,0.55)"
            strokeWidth="1.2"
          />
          <text x="232" y="66.5" textAnchor="middle" className="svg-abxy">
            Y
          </text>

          <circle
            cx="213"
            cy="82"
            r="10"
            fill={pressed(ButtonMask.X) ? '#38bdf8' : 'rgba(56,189,248,0.16)'}
            stroke="rgba(56,189,248,0.55)"
            strokeWidth="1.2"
          />
          <text x="213" y="85.5" textAnchor="middle" className="svg-abxy">
            X
          </text>

          <circle
            cx="251"
            cy="82"
            r="10"
            fill={pressed(ButtonMask.B) ? '#f87171' : 'rgba(248,113,113,0.16)'}
            stroke="rgba(248,113,113,0.55)"
            strokeWidth="1.2"
          />
          <text x="251" y="85.5" textAnchor="middle" className="svg-abxy">
            B
          </text>

          <circle
            cx="232"
            cy="101"
            r="10"
            fill={pressed(ButtonMask.A) ? '#4ade80' : 'rgba(74,222,128,0.16)'}
            stroke="rgba(74,222,128,0.55)"
            strokeWidth="1.2"
          />
          <text x="232" y="104.5" textAnchor="middle" className="svg-abxy">
            A
          </text>
        </g>
      </svg>
    </div>
  );
}
