interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 40 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className="brand-mark-svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sb-tile-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1b2634" />
          <stop offset="1" stopColor="#0a0e14" />
        </linearGradient>
        <linearGradient id="sb-accent" x1="10" y1="10" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#86efac" />
          <stop offset="0.45" stopColor="#22c55e" />
          <stop offset="1" stopColor="#15803d" />
        </linearGradient>
        <radialGradient id="sb-glow" cx="50%" cy="45%" r="55%">
          <stop offset="0" stopColor="#22c55e" stopOpacity="0.34" />
          <stop offset="1" stopColor="#22c55e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect
        x="1.5"
        y="1.5"
        width="45"
        height="45"
        rx="13"
        fill="url(#sb-tile-bg)"
        stroke="url(#sb-accent)"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#sb-glow)" />
      <circle cx="24" cy="24" r="12.5" stroke="url(#sb-accent)" strokeWidth="3" />
      <path
        d="M16.5 16.5L31.5 31.5M31.5 16.5L16.5 31.5"
        stroke="url(#sb-accent)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface PlayerLedRingProps {
  slot: 0 | 1 | 2 | 3;
  color: string;
  active: boolean;
  size?: number;
}

/**
 * Xbox 360-inspired 4-quadrant player LED ring highlighting the assigned slot.
 */
export function PlayerLedRing({ slot, color, active, size = 18 }: PlayerLedRingProps) {
  const dim = 'rgba(255,255,255,0.12)';
  const lit = (idx: number) => (active && slot === idx ? color : dim);
  const glow = (idx: number) => (active && slot === idx ? `drop-shadow(0 0 4px ${color})` : undefined);

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {/* Top-Left: 1P (slot 0) */}
      <path
        d="M3.2 10.6A9 9 0 0 1 10.6 3.2"
        stroke={lit(0)}
        strokeWidth="2.8"
        strokeLinecap="round"
        style={{ filter: glow(0) }}
      />
      {/* Top-Right: 2P (slot 1) */}
      <path
        d="M13.4 3.2A9 9 0 0 1 20.8 10.6"
        stroke={lit(1)}
        strokeWidth="2.8"
        strokeLinecap="round"
        style={{ filter: glow(1) }}
      />
      {/* Bottom-Left: 3P (slot 2) */}
      <path
        d="M3.2 13.4A9 9 0 0 0 10.6 20.8"
        stroke={lit(2)}
        strokeWidth="2.8"
        strokeLinecap="round"
        style={{ filter: glow(2) }}
      />
      {/* Bottom-Right: 4P (slot 3) */}
      <path
        d="M13.4 20.8A9 9 0 0 0 20.8 13.4"
        stroke={lit(3)}
        strokeWidth="2.8"
        strokeLinecap="round"
        style={{ filter: glow(3) }}
      />
      <circle cx="12" cy="12" r="2.2" fill={active ? color : 'rgba(255,255,255,0.22)'} />
    </svg>
  );
}
