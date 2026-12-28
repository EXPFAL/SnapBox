import { memo } from 'react';

/** Idle controller sprite. The shell and glints inherit the seat's palette. */
export const PixelPad = memo(function PixelPad() {
  return (
    <svg className="pixel-pad" viewBox="0 0 72 44" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="currentColor" d="M5 12h1v2h2v1H6v2H5v-2H3v-1h2zM65 24h1v2h2v1h-2v2h-1v-2h-2v-1h2zM58 5h2v2h-2zM9 30h1v1H9z" />
      <g transform="translate(11 5)">
        <path fill="#100f20" d="M9 0h10v3h12V0h10v2h3v3h2v4h2v6h1v5h1v11h-2v2h-2v1h-7v-2h-2v-2h-2v-3H15v3h-2v2h-2v2H4v-1H2v-2H0V20h1v-5h1V9h2V5h2V2h3z" />
        <path fill="#726d8a" d="M9 1h9v2H8V2h1zm23 0h9v1h1v1H32z" />
        <path fill="var(--shade)" d="M8 4h34v2h2v4h2v6h1v5h1v9h-2v2h-6v-2h-2v-3h-2v-2H14v2h-2v3h-2v2H4v-2H2v-9h1v-5h1v-6h2V6h2z" />
        <path fill="var(--shell)" d="M8 4h34v2h2v4h1v6h1v5h1v7h-2v2h-4v-2h-2v-3h-2v-2H13v2h-2v3H9v2H5v-2H3v-7h1v-5h1v-6h1V6h2z" />
        <path fill="currentColor" d="M8 4h34v2h1v4h1v7h-2v2h-5v2H13v-2H8v-2H6V8h2z" />
        <path fill="var(--shine)" d="M9 4h32v1H9zM7 6h4v1H8v2H7zm-2 6h1v4H5zm-1 5h1v4H4zm39-9h1v3h-1z" />
        <path fill="var(--shade)" d="M11 9h5v3h3v5h-3v3h-5v-3H8v-5h3zM20 15h4v2h-4zm6 0h4v2h-4z" />
        <path fill="#211f38" d="M11 8h5v3h3v5h-3v3h-5v-3H8v-5h3zM20 14h4v2h-4zm6 0h4v2h-4z" />
        <path fill="#56536d" d="M12 9h3v1h-3zm-3 3h3v1H9z" />
        <path fill="#2b2642" d="M12 13h3v2h-3z" />
        <path fill="var(--shine)" d="M23 7h4v2h-4z" />
        {[[37, 9, '#ffdc6c'], [33, 13, '#87b7ff'], [41, 13, '#ff7a91'], [37, 17, '#baff86']].map(([x, y, color]) => (
          <g key={color} transform={`translate(${x} ${y})`}>
            <path fill="#211f38" d="M-1-2h3v1h1v3H2v1h-3V2h-1v-3h1z" />
            <path fill={String(color)} d="M-1-1h3v2h-3zM0 1h1v1H0z" />
          </g>
        ))}
      </g>
    </svg>
  );
});
