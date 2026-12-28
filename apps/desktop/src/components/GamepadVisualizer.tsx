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
  const lsCenterX = 84;
  const lsCenterY = 78;
  const lsOffX = (input.lx / 32768) * 10.5;
  const lsOffY = -(input.ly / 32768) * 10.5;
  const lsX = lsCenterX + lsOffX;
  const lsY = lsCenterY + lsOffY;

  const rsCenterX = 197;
  const rsCenterY = 114;
  const rsOffX = (input.rx / 32768) * 10.5;
  const rsOffY = -(input.ry / 32768) * 10.5;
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
        viewBox="4 14 312 190"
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
          <linearGradient id={shellGradId} x1="160" y1="30" x2="160" y2="196" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#2a2842" />
            <stop offset="0.38" stopColor="#1b1a2e" />
            <stop offset="1" stopColor="#12111e" />
          </linearGradient>
          <linearGradient id={rimGradId} x1="160" y1="30" x2="160" y2="196" gradientUnits="userSpaceOnUse">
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
              d="M16 126 C8 142 8 164 17 178"
              fill="none"
              stroke={accentColor}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M11 120 C5 140 5 168 13 184"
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
              d="M304 126 C312 142 312 164 303 178"
              fill="none"
              stroke={accentColor}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M309 120 C315 140 315 168 307 184"
              fill="none"
              stroke={accentColor}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.6"
            />
          </g>
        )}

        {/* Wrap-around curved Bumpers (LB / RB) */}
        <path
          d="M54 44 C60 28 78 20 102 20 C114 20 121 23 124 28 L122 36 C102 32 78 35 58 49 Z"
          fill={pressed(ButtonMask.LEFT_SHOULDER) ? accentColor : '#2d2b45'}
          stroke={pressed(ButtonMask.LEFT_SHOULDER) ? '#ffffff' : idleStroke}
          strokeWidth="1.2"
          filter={pressed(ButtonMask.LEFT_SHOULDER) ? `url(#${glowId})` : undefined}
        />
        <text
          x="89"
          y="32"
          textAnchor="middle"
          className="svg-label"
          fill={pressed(ButtonMask.LEFT_SHOULDER) ? '#090d12' : '#e2e8f0'}
        >
          LB
        </text>

        <path
          d="M266 44 C260 28 242 20 218 20 C206 20 199 23 196 28 L198 36 C218 32 242 35 262 49 Z"
          fill={pressed(ButtonMask.RIGHT_SHOULDER) ? accentColor : '#2d2b45'}
          stroke={pressed(ButtonMask.RIGHT_SHOULDER) ? '#ffffff' : idleStroke}
          strokeWidth="1.2"
          filter={pressed(ButtonMask.RIGHT_SHOULDER) ? `url(#${glowId})` : undefined}
        />
        <text
          x="231"
          y="32"
          textAnchor="middle"
          className="svg-label"
          fill={pressed(ButtonMask.RIGHT_SHOULDER) ? '#090d12' : '#e2e8f0'}
        >
          RB
        </text>

        {/* Chunky Ergonomic Xbox Series X|S Body Silhouette */}
        <path
          d="M160 32 C182 32 198 29 218 30 C246 31 268 42 278 66 C288 90 297 128 298 158 C299 180 286 196 268 196 C252 196 240 183 230 164 C222 149 214 142 198 141 C184 140 174 140 160 140 C146 140 136 140 122 141 C106 142 98 149 90 164 C80 183 68 196 52 196 C34 196 21 180 22 158 C23 128 32 90 42 66 C52 42 74 31 102 30 C122 29 138 32 160 32 Z"
          fill={`url(#${shellGradId})`}
          stroke={`url(#${rimGradId})`}
          strokeWidth="1.5"
        />

        {/* Subtle recessed palm grip seams */}
        <path
          d="M47 110 C37 136 34 166 42 188"
          fill="none"
          stroke={`url(#${gripGradId})`}
          strokeWidth="1.6"
        />
        <path
          d="M273 110 C283 136 286 166 278 188"
          fill="none"
          stroke={`url(#${gripGradId})`}
          strokeWidth="1.6"
        />

        {/* High Glossy Xbox Guide Orb */}
        <circle
          cx="160"
          cy="54"
          r="12"
          fill={pressed(ButtonMask.GUIDE) ? accentColor : '#0f141c'}
          stroke={active ? accentColor : 'rgba(255,255,255,0.2)'}
          strokeWidth={pressed(ButtonMask.GUIDE) ? '2' : '1.5'}
          filter={pressed(ButtonMask.GUIDE) || active ? `url(#${glowId})` : undefined}
        />
        <path
          d="M153.5 47.5 Q160 52.5 166.5 60.5 M166.5 47.5 Q160 52.5 153.5 60.5"
          fill="none"
          stroke={pressed(ButtonMask.GUIDE) ? '#090d12' : active ? accentColor : '#cbd5e1'}
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Circular View (Back) & Menu (Start) Buttons */}
        <g>
          <circle
            cx="134"
            cy="78"
            r="6"
            fill={pressed(ButtonMask.BACK) ? accentColor : idleFill}
            stroke={pressed(ButtonMask.BACK) ? '#fff' : idleStroke}
            strokeWidth="1"
            filter={pressed(ButtonMask.BACK) ? `url(#${glowId})` : undefined}
          />
          <rect
            x="130.8"
            y="75.2"
            width="4"
            height="3.4"
            rx="0.6"
            fill="none"
            stroke={pressed(ButtonMask.BACK) ? '#090d12' : '#94a3b8'}
            strokeWidth="0.8"
          />
          <rect
            x="133.2"
            y="77.4"
            width="4"
            height="3.4"
            rx="0.6"
            fill="none"
            stroke={pressed(ButtonMask.BACK) ? '#090d12' : '#94a3b8'}
            strokeWidth="0.8"
          />
        </g>

        <g>
          <circle
            cx="186"
            cy="78"
            r="6"
            fill={pressed(ButtonMask.START) ? accentColor : idleFill}
            stroke={pressed(ButtonMask.START) ? '#fff' : idleStroke}
            strokeWidth="1"
            filter={pressed(ButtonMask.START) ? `url(#${glowId})` : undefined}
          />
          <path
            d="M183 75.8h6M183 78h6M183 80.2h6"
            stroke={pressed(ButtonMask.START) ? '#090d12' : '#94a3b8'}
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>

        {/* Left Stick Well + Deflection Line + Cap (upper asymmetric) */}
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
          r="12.5"
          fill={pressed(ButtonMask.LEFT_THUMB) ? accentColor : `url(#${capGradId})`}
          stroke={pressed(ButtonMask.LEFT_THUMB) ? '#ffffff' : active ? accentColor : 'rgba(255,255,255,0.28)'}
          strokeWidth="1.5"
          filter={pressed(ButtonMask.LEFT_THUMB) ? `url(#${glowId})` : undefined}
        />
        <circle
          cx={lsX}
          cy={lsY}
          r="7.2"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />

        {/* Xbox Series Hybrid Faceted D-Pad Dish */}
        <g transform="translate(123 114)">
          <circle cx="0" cy="0" r="20" fill="rgba(5,8,12,0.68)" stroke="rgba(255,255,255,0.12)" />
          {/* Subtle diagonal facet highlights */}
          <path
            d="M-6 -6 L-12 -12 M6 -6 L12 -12 M-6 6 L-12 12 M6 6 L12 12"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M-5.5 -5.5 L-5.5 -17 Q0 -19 5.5 -17 L5.5 -5.5 Z"
            fill={pressed(ButtonMask.DPAD_UP) ? accentColor : 'rgba(255,255,255,0.1)'}
            filter={pressed(ButtonMask.DPAD_UP) ? `url(#${glowId})` : undefined}
          />
          <path
            d="M-5.5 5.5 L-5.5 17 Q0 19 5.5 17 L5.5 5.5 Z"
            fill={pressed(ButtonMask.DPAD_DOWN) ? accentColor : 'rgba(255,255,255,0.1)'}
            filter={pressed(ButtonMask.DPAD_DOWN) ? `url(#${glowId})` : undefined}
          />
          <path
            d="M-5.5 -5.5 L-17 -5.5 Q-19 0 -17 5.5 L-5.5 5.5 Z"
            fill={pressed(ButtonMask.DPAD_LEFT) ? accentColor : 'rgba(255,255,255,0.1)'}
            filter={pressed(ButtonMask.DPAD_LEFT) ? `url(#${glowId})` : undefined}
          />
          <path
            d="M5.5 -5.5 L17 -5.5 Q19 0 17 5.5 L5.5 5.5 Z"
            fill={pressed(ButtonMask.DPAD_RIGHT) ? accentColor : 'rgba(255,255,255,0.1)'}
            filter={pressed(ButtonMask.DPAD_RIGHT) ? `url(#${glowId})` : undefined}
          />
          <rect x="-5.5" y="-5.5" width="11" height="11" rx="2" fill="rgba(255,255,255,0.08)" />
        </g>

        {/* Right Stick Well + Deflection Line + Cap (lower symmetric with D-Pad) */}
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
          r="11.5"
          fill={pressed(ButtonMask.RIGHT_THUMB) ? accentColor : `url(#${capGradId})`}
          stroke={pressed(ButtonMask.RIGHT_THUMB) ? '#ffffff' : active ? accentColor : 'rgba(255,255,255,0.28)'}
          strokeWidth="1.5"
          filter={pressed(ButtonMask.RIGHT_THUMB) ? `url(#${glowId})` : undefined}
        />
        <circle
          cx={rsX}
          cy={rsY}
          r="6.5"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />

        {/* Glossy Jewel ABXY Diamond centered at (236, 78) */}
        <g>
          {/* Y */}
          <circle
            cx="236"
            cy="59.5"
            r="10.5"
            fill={pressed(ButtonMask.Y) ? '#facc15' : 'rgba(250,204,21,0.12)'}
            stroke={pressed(ButtonMask.Y) ? '#fef08a' : 'rgba(250,204,21,0.62)'}
            strokeWidth="1.4"
            filter={pressed(ButtonMask.Y) ? `url(#${glowId})` : undefined}
          />
          <text
            x="236"
            y="63"
            textAnchor="middle"
            className="svg-abxy"
            fill={pressed(ButtonMask.Y) ? '#1c1917' : '#fde047'}
          >
            Y
          </text>

          {/* X */}
          <circle
            cx="217.5"
            cy="78"
            r="10.5"
            fill={pressed(ButtonMask.X) ? '#38bdf8' : 'rgba(56,189,248,0.12)'}
            stroke={pressed(ButtonMask.X) ? '#bae6fd' : 'rgba(56,189,248,0.62)'}
            strokeWidth="1.4"
            filter={pressed(ButtonMask.X) ? `url(#${glowId})` : undefined}
          />
          <text
            x="217.5"
            y="81.5"
            textAnchor="middle"
            className="svg-abxy"
            fill={pressed(ButtonMask.X) ? '#082f49' : '#7dd3fc'}
          >
            X
          </text>

          {/* B */}
          <circle
            cx="254.5"
            cy="78"
            r="10.5"
            fill={pressed(ButtonMask.B) ? '#f87171' : 'rgba(248,113,113,0.12)'}
            stroke={pressed(ButtonMask.B) ? '#fecaca' : 'rgba(248,113,113,0.62)'}
            strokeWidth="1.4"
            filter={pressed(ButtonMask.B) ? `url(#${glowId})` : undefined}
          />
          <text
            x="254.5"
            y="81.5"
            textAnchor="middle"
            className="svg-abxy"
            fill={pressed(ButtonMask.B) ? '#450a0a' : '#fca5a5'}
          >
            B
          </text>

          {/* A */}
          <circle
            cx="236"
            cy="96.5"
            r="10.5"
            fill={pressed(ButtonMask.A) ? '#4ade80' : 'rgba(74,222,128,0.12)'}
            stroke={pressed(ButtonMask.A) ? '#bbf7d0' : 'rgba(74,222,128,0.62)'}
            strokeWidth="1.4"
            filter={pressed(ButtonMask.A) ? `url(#${glowId})` : undefined}
          />
          <text
            x="236"
            y="100"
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
