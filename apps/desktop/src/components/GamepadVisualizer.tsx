import { useId } from 'react';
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
  const uid = useId().replace(/:/g, '');
  const b = input.buttons;
  const pressed = (mask: number) => (b & mask) !== 0;

  // Map [-32768, 32767] to visual offset in SVG pixels; screen Y is inverted relative to stick Y.
  const lsCenterX = 89;
  const lsCenterY = 82;
  const lsOffX = (input.lx / 32768) * 11;
  const lsOffY = -(input.ly / 32768) * 11;
  const lsX = lsCenterX + lsOffX;
  const lsY = lsCenterY + lsOffY;

  const rsCenterX = 187;
  const rsCenterY = 114;
  const rsOffX = (input.rx / 32768) * 11;
  const rsOffY = -(input.ry / 32768) * 11;
  const rsX = rsCenterX + rsOffX;
  const rsY = rsCenterY + rsOffY;

  const ltPct = Math.round((input.lt / 255) * 100);
  const rtPct = Math.round((input.rt / 255) * 100);
  const largeStrength = rumble.largeMotor / 255;
  const smallStrength = rumble.smallMotor / 255;
  const rumbleStrength = Math.max(largeStrength, smallStrength);

  const glowId = `sb-glow-${uid}`;
  const shellGradId = `sb-shell-${uid}`;
  const rimGradId = `sb-rim-${uid}`;
  const gripGradId = `sb-grip-${uid}`;
  const capGradId = `sb-cap-${uid}`;

  const idleFill = 'rgba(255, 255, 255, 0.06)';
  const idleStroke = 'rgba(255, 255, 255, 0.14)';

  return (
    <div
      className={`visualizer ${active ? 'is-active' : 'is-idle'}`}
      style={{
        boxShadow:
          rumbleStrength > 0.05
            ? `inset 0 0 ${Math.round(28 * rumbleStrength)}px color-mix(in srgb, ${accentColor} 38%, transparent), 0 0 ${Math.round(18 * rumbleStrength)}px color-mix(in srgb, ${accentColor} 32%, transparent)`
            : undefined,
      }}
    >
      <div className="trigger-bars">
        <div className="trigger-meter">
          <span className="trigger-label">LT</span>
          <div className="trigger-track">
            <div
              className="trigger-fill"
              style={{
                width: `${ltPct}%`,
                background: `linear-gradient(90deg, color-mix(in srgb, ${accentColor} 55%, #000), ${accentColor})`,
                boxShadow: ltPct > 4 ? `0 0 10px ${accentColor}` : undefined,
              }}
            />
          </div>
          <span className="trigger-val">{input.lt}</span>
        </div>
        <div className="trigger-meter">
          <span className="trigger-val">{input.rt}</span>
          <div className="trigger-track">
            <div
              className="trigger-fill trigger-fill-right"
              style={{
                width: `${rtPct}%`,
                background: `linear-gradient(270deg, color-mix(in srgb, ${accentColor} 55%, #000), ${accentColor})`,
                boxShadow: rtPct > 4 ? `0 0 10px ${accentColor}` : undefined,
              }}
            />
          </div>
          <span className="trigger-label">RT</span>
        </div>
      </div>

      <svg
        viewBox="12 14 296 156"
        preserveAspectRatio="xMidYMid meet"
        className="gamepad-svg"
        aria-label="Xbox 手柄实时状态预览"
      >
        <defs>
          <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id={shellGradId} x1="160" y1="34" x2="160" y2="166" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#2a2842" />
            <stop offset="0.38" stopColor="#1b1a2e" />
            <stop offset="1" stopColor="#12111e" />
          </linearGradient>
          <linearGradient id={rimGradId} x1="160" y1="36" x2="160" y2="164" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="rgba(255,255,255,0.34)" />
            <stop offset="0.45" stopColor="rgba(255,255,255,0.12)" />
            <stop offset="1" stopColor="rgba(255,255,255,0.05)" />
          </linearGradient>
          <linearGradient id={gripGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="rgba(255,255,255,0.05)" />
            <stop offset="1" stopColor="rgba(0,0,0,0.28)" />
          </linearGradient>
          <radialGradient id={capGradId} cx="35%" cy="30%" r="70%">
            <stop offset="0" stopColor="#475569" />
            <stop offset="0.65" stopColor="#1e293b" />
            <stop offset="1" stopColor="#0f172a" />
          </radialGradient>
        </defs>

        {/* Dual-motor rumble wave arcs */}
        {largeStrength > 0.05 && (
          <g opacity={Math.min(1, 0.25 + largeStrength * 0.75)} filter={`url(#${glowId})`}>
            <path
              d="M14 106 C6 118 6 138 16 150"
              fill="none"
              stroke={accentColor}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M9 100 C-1 116 -1 142 11 156"
              fill="none"
              stroke={accentColor}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.6"
            />
          </g>
        )}
        {smallStrength > 0.05 && (
          <g opacity={Math.min(1, 0.25 + smallStrength * 0.75)} filter={`url(#${glowId})`}>
            <path
              d="M306 106 C314 118 314 138 304 150"
              fill="none"
              stroke={accentColor}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M311 100 C321 116 321 142 309 156"
              fill="none"
              stroke={accentColor}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.6"
            />
          </g>
        )}

        {/* Contoured Bumpers (LB / RB) */}
        <path
          d="M52 34 C52 25 60 21 71 21 H102 C107 21 110 24 110 29 V35 H52 Z"
          fill={pressed(ButtonMask.LEFT_SHOULDER) ? accentColor : '#2d2b45'}
          stroke={pressed(ButtonMask.LEFT_SHOULDER) ? '#ffffff' : idleStroke}
          strokeWidth="1.2"
          filter={pressed(ButtonMask.LEFT_SHOULDER) ? `url(#${glowId})` : undefined}
        />
        <text
          x="81"
          y="31"
          textAnchor="middle"
          className="svg-label"
          fill={pressed(ButtonMask.LEFT_SHOULDER) ? '#090d12' : '#e2e8f0'}
        >
          LB
        </text>

        <path
          d="M210 35 V29 C210 24 213 21 218 21 H249 C260 21 268 25 268 34 V35 Z"
          fill={pressed(ButtonMask.RIGHT_SHOULDER) ? accentColor : '#2d2b45'}
          stroke={pressed(ButtonMask.RIGHT_SHOULDER) ? '#ffffff' : idleStroke}
          strokeWidth="1.2"
          filter={pressed(ButtonMask.RIGHT_SHOULDER) ? `url(#${glowId})` : undefined}
        />
        <text
          x="239"
          y="31"
          textAnchor="middle"
          className="svg-label"
          fill={pressed(ButtonMask.RIGHT_SHOULDER) ? '#090d12' : '#e2e8f0'}
        >
          RB
        </text>

        {/* Sculpted Controller Silhouette */}
        <path
          d="M78 36 H242 C266 36 283 54 290 80 L302 132 C306 151 293 166 276 163 C262 161 250 145 237 134 C227 126 218 123 203 123 H117 C102 123 93 126 83 134 C70 145 58 161 44 163 C27 166 14 151 18 132 L30 80 C37 54 54 36 78 36 Z"
          fill={`url(#${shellGradId})`}
          stroke={`url(#${rimGradId})`}
          strokeWidth="1.5"
        />

        {/* Subtle recessed palm grip seams */}
        <path
          d="M52 104 C44 122 39 144 43 159"
          fill="none"
          stroke={`url(#${gripGradId})`}
          strokeWidth="1.6"
        />
        <path
          d="M268 104 C276 122 281 144 277 159"
          fill="none"
          stroke={`url(#${gripGradId})`}
          strokeWidth="1.6"
        />

        {/* Center Top Bezel */}
        <path
          d="M126 36 H194 L186 52 H134 Z"
          fill="rgba(0,0,0,0.28)"
          stroke="rgba(255,255,255,0.06)"
        />

        {/* Guide / Xbox Button */}
        <circle
          cx="160"
          cy="58"
          r="11.5"
          fill={pressed(ButtonMask.GUIDE) ? accentColor : '#0f141c'}
          stroke={active ? accentColor : 'rgba(255,255,255,0.18)'}
          strokeWidth={pressed(ButtonMask.GUIDE) ? '2' : '1.5'}
          filter={pressed(ButtonMask.GUIDE) || active ? `url(#${glowId})` : undefined}
        />
        <path
          d="M155 53 L165 63 M165 53 L155 63"
          stroke={pressed(ButtonMask.GUIDE) ? '#090d12' : active ? accentColor : '#94a3b8'}
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* View (Back) & Menu (Start) */}
        <rect
          x="125"
          y="76"
          width="17"
          height="10"
          rx="5"
          fill={pressed(ButtonMask.BACK) ? accentColor : idleFill}
          stroke={pressed(ButtonMask.BACK) ? '#fff' : idleStroke}
          strokeWidth="1"
          filter={pressed(ButtonMask.BACK) ? `url(#${glowId})` : undefined}
        />
        <rect
          x="178"
          y="76"
          width="17"
          height="10"
          rx="5"
          fill={pressed(ButtonMask.START) ? accentColor : idleFill}
          stroke={pressed(ButtonMask.START) ? '#fff' : idleStroke}
          strokeWidth="1"
          filter={pressed(ButtonMask.START) ? `url(#${glowId})` : undefined}
        />

        {/* Left Stick Well + Deflection Line + Cap */}
        <circle cx={lsCenterX} cy={lsCenterY} r="23" fill="rgba(5,8,12,0.72)" stroke={idleStroke} />
        <path
          d={`M${lsCenterX} ${lsCenterY - 21}v3M${lsCenterX} ${lsCenterY + 18}v3M${lsCenterX - 21} ${lsCenterY}h3M${lsCenterX + 18} ${lsCenterY}h3`}
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />
        {(Math.abs(lsOffX) > 0.4 || Math.abs(lsOffY) > 0.4) && (
          <line
            x1={lsCenterX}
            y1={lsCenterY}
            x2={lsX}
            y2={lsY}
            stroke={accentColor}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />
        )}
        <circle
          cx={lsX}
          cy={lsY}
          r="12"
          fill={pressed(ButtonMask.LEFT_THUMB) ? accentColor : `url(#${capGradId})`}
          stroke={pressed(ButtonMask.LEFT_THUMB) ? '#ffffff' : active ? accentColor : 'rgba(255,255,255,0.28)'}
          strokeWidth="1.5"
          filter={pressed(ButtonMask.LEFT_THUMB) ? `url(#${glowId})` : undefined}
        />
        <circle
          cx={lsX}
          cy={lsY}
          r="6.8"
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1"
        />

        {/* Sculpted Faceted D-Pad Dish */}
        <g transform="translate(133 114)">
          <circle cx="0" cy="0" r="21" fill="rgba(5,8,12,0.65)" stroke="rgba(255,255,255,0.08)" />
          <path
            d="M-6 -6 L-6 -18 Q0 -20 6 -18 L6 -6 Z"
            fill={pressed(ButtonMask.DPAD_UP) ? accentColor : 'rgba(255,255,255,0.08)'}
            filter={pressed(ButtonMask.DPAD_UP) ? `url(#${glowId})` : undefined}
          />
          <path
            d="M-6 6 L-6 18 Q0 20 6 18 L6 6 Z"
            fill={pressed(ButtonMask.DPAD_DOWN) ? accentColor : 'rgba(255,255,255,0.08)'}
            filter={pressed(ButtonMask.DPAD_DOWN) ? `url(#${glowId})` : undefined}
          />
          <path
            d="M-6 -6 L-18 -6 Q-20 0 -18 6 L-6 6 Z"
            fill={pressed(ButtonMask.DPAD_LEFT) ? accentColor : 'rgba(255,255,255,0.08)'}
            filter={pressed(ButtonMask.DPAD_LEFT) ? `url(#${glowId})` : undefined}
          />
          <path
            d="M6 -6 L18 -6 Q20 0 18 6 L6 6 Z"
            fill={pressed(ButtonMask.DPAD_RIGHT) ? accentColor : 'rgba(255,255,255,0.08)'}
            filter={pressed(ButtonMask.DPAD_RIGHT) ? `url(#${glowId})` : undefined}
          />
          <rect x="-6" y="-6" width="12" height="12" rx="2" fill="rgba(255,255,255,0.06)" />
        </g>

        {/* Right Stick Well + Deflection Line + Cap */}
        <circle cx={rsCenterX} cy={rsCenterY} r="21" fill="rgba(5,8,12,0.72)" stroke={idleStroke} />
        <path
          d={`M${rsCenterX} ${rsCenterY - 19}v3M${rsCenterX} ${rsCenterY + 16}v3M${rsCenterX - 19} ${rsCenterY}h3M${rsCenterX + 16} ${rsCenterY}h3`}
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />
        {(Math.abs(rsOffX) > 0.4 || Math.abs(rsOffY) > 0.4) && (
          <line
            x1={rsCenterX}
            y1={rsCenterY}
            x2={rsX}
            y2={rsY}
            stroke={accentColor}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />
        )}
        <circle
          cx={rsX}
          cy={rsY}
          r="11"
          fill={pressed(ButtonMask.RIGHT_THUMB) ? accentColor : `url(#${capGradId})`}
          stroke={pressed(ButtonMask.RIGHT_THUMB) ? '#ffffff' : active ? accentColor : 'rgba(255,255,255,0.28)'}
          strokeWidth="1.5"
          filter={pressed(ButtonMask.RIGHT_THUMB) ? `url(#${glowId})` : undefined}
        />
        <circle
          cx={rsX}
          cy={rsY}
          r="6"
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1"
        />

        {/* Glossy Jewel ABXY Diamond */}
        <g>
          {/* Y */}
          <circle
            cx="232"
            cy="62"
            r="10.2"
            fill={pressed(ButtonMask.Y) ? '#facc15' : 'rgba(250,204,21,0.12)'}
            stroke={pressed(ButtonMask.Y) ? '#fef08a' : 'rgba(250,204,21,0.58)'}
            strokeWidth="1.4"
            filter={pressed(ButtonMask.Y) ? `url(#${glowId})` : undefined}
          />
          <text
            x="232"
            y="65.5"
            textAnchor="middle"
            className="svg-abxy"
            fill={pressed(ButtonMask.Y) ? '#1c1917' : '#fde047'}
          >
            Y
          </text>

          {/* X */}
          <circle
            cx="212"
            cy="82"
            r="10.2"
            fill={pressed(ButtonMask.X) ? '#38bdf8' : 'rgba(56,189,248,0.12)'}
            stroke={pressed(ButtonMask.X) ? '#bae6fd' : 'rgba(56,189,248,0.58)'}
            strokeWidth="1.4"
            filter={pressed(ButtonMask.X) ? `url(#${glowId})` : undefined}
          />
          <text
            x="212"
            y="85.5"
            textAnchor="middle"
            className="svg-abxy"
            fill={pressed(ButtonMask.X) ? '#082f49' : '#7dd3fc'}
          >
            X
          </text>

          {/* B */}
          <circle
            cx="252"
            cy="82"
            r="10.2"
            fill={pressed(ButtonMask.B) ? '#f87171' : 'rgba(248,113,113,0.12)'}
            stroke={pressed(ButtonMask.B) ? '#fecaca' : 'rgba(248,113,113,0.58)'}
            strokeWidth="1.4"
            filter={pressed(ButtonMask.B) ? `url(#${glowId})` : undefined}
          />
          <text
            x="252"
            y="85.5"
            textAnchor="middle"
            className="svg-abxy"
            fill={pressed(ButtonMask.B) ? '#450a0a' : '#fca5a5'}
          >
            B
          </text>

          {/* A */}
          <circle
            cx="232"
            cy="102"
            r="10.2"
            fill={pressed(ButtonMask.A) ? '#4ade80' : 'rgba(74,222,128,0.12)'}
            stroke={pressed(ButtonMask.A) ? '#bbf7d0' : 'rgba(74,222,128,0.58)'}
            strokeWidth="1.4"
            filter={pressed(ButtonMask.A) ? `url(#${glowId})` : undefined}
          />
          <text
            x="232"
            y="105.5"
            textAnchor="middle"
            className="svg-abxy"
            fill={pressed(ButtonMask.A) ? '#052e16' : '#86efac'}
          >
            A
          </text>
        </g>
      </svg>
    </div>
  );
}
