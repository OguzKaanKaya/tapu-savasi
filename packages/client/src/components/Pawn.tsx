import type { ReactNode } from 'react';

/** Piyon çizimleri (24x24). Dolgu oyuncunun rengi, kenar beyaz. */
const SHAPES: Record<string, ReactNode> = {
  hat: (
    <>
      <ellipse cx="12" cy="18.5" rx="10" ry="3" />
      <path d="M6.5 18V6.8C6.5 5.3 9 4 12 4s5.5 1.3 5.5 2.8V18z" />
      <path d="M6.5 13.2h11v2.6h-11z" className="pawn-dark" />
    </>
  ),
  plane: (
    <path d="M21.5 13.5v-2L13.6 8V3.6c0-.9-.7-1.6-1.6-1.6s-1.6.7-1.6 1.6V8L2.5 11.5v2l7.9-1.9v5.1l-2.4 1.8V20l4-1.1 4 1.1v-1.5l-2.4-1.8v-5.1z" />
  ),
  car: (
    <>
      <path d="M3 15.5v-3.2l2.2-.6 2.3-4.2c.3-.6 1-1 1.7-1h5.6c.7 0 1.3.4 1.7.9l2.7 4.3 1.8.5c.6.2 1 .7 1 1.3v2z" />
      <path d="M8.6 8.2h3v3.3H7z M13 8.2h2.4l1.9 3.3H13z" className="pawn-light" />
      <circle cx="7.3" cy="16.4" r="2.4" className="pawn-dark" />
      <circle cx="16.8" cy="16.4" r="2.4" className="pawn-dark" />
    </>
  ),
  ship: (
    <>
      <path d="M2.5 14.5h19l-2.8 5.5H5.3z" />
      <path d="M11.2 3v10.5h1.6V3z" />
      <path d="M12.8 4.2 19 12.5h-6.2z" className="pawn-light" />
      <path d="M11.2 6 5.8 12.5h5.4z" />
    </>
  ),
  rocket: (
    <>
      <path d="M12 2c3.3 2.3 4.8 6 4.8 9.8V16H7.2v-4.2C7.2 8 8.7 4.3 12 2z" />
      <circle cx="12" cy="9.5" r="2" className="pawn-light" />
      <path d="M7.2 12.5 4 16.2V19l3.2-1.6z M16.8 12.5l3.2 3.7V19l-3.2-1.6z" />
      <path d="M9.7 17h4.6l-1 4.5h-2.6z" className="pawn-flame" />
    </>
  ),
  crown: (
    <>
      <path d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19.3 18H4.7z" />
      <path d="M4.7 18.8h14.6v2.2H4.7z" />
      <circle cx="12" cy="13.6" r="1.6" className="pawn-light" />
    </>
  ),
  cat: (
    <>
      <path d="M4 4.5 8.5 8.2a9.4 9.4 0 0 1 7 0L20 4.5l-.6 7.5c.4 1 .6 1.9.6 2.9 0 3.9-3.6 6.6-8 6.6s-8-2.7-8-6.6c0-1 .2-1.9.6-2.9z" />
      <ellipse cx="9" cy="13.5" rx="1.2" ry="1.6" className="pawn-dark" />
      <ellipse cx="15" cy="13.5" rx="1.2" ry="1.6" className="pawn-dark" />
      <path d="M11 16.3h2l-1 1.1z" className="pawn-dark" />
    </>
  ),
  umbrella: (
    <>
      <path d="M12 3C6.8 3 2.6 6.7 2.5 11.5c.9-.9 2-1.4 3.2-1.4s2.3.5 3.1 1.4c.8-.9 1.9-1.4 3.2-1.4s2.4.5 3.2 1.4c.8-.9 1.9-1.4 3.1-1.4s2.3.5 3.2 1.4C21.4 6.7 17.2 3 12 3z" />
      <path d="M11.2 11h1.6v6.8c0 1.8-1.2 3.2-3 3.2s-3-1.4-3-3.2h1.6c0 .9.6 1.6 1.4 1.6s1.4-.7 1.4-1.6z" />
    </>
  ),
  trophy: (
    <>
      <path d="M6.5 3h11v5.5c0 3.2-2.4 5.8-5.5 5.8s-5.5-2.6-5.5-5.8z" />
      <path d="M6.6 5H3.5v1.6c0 2.2 1.6 3.9 3.7 4.2l.4-1.6C6.2 8.9 5.2 7.9 5.2 6.6h1.4z M17.4 5h3.1v1.6c0 2.2-1.6 3.9-3.7 4.2l-.4-1.6c1.4-.3 2.4-1.3 2.4-2.6h-1.4z" />
      <path d="M10.6 14h2.8v3.3h-2.8z" />
      <path d="M7 17.3h10V21H7z" />
    </>
  ),
  diamond: (
    <>
      <path d="M6.2 3.5h11.6L22 9.2 12 21 2 9.2z" />
      <path d="M2 9.2h20 M6.2 3.5 9 9.2l3 11.8 3-11.8 2.8-5.7 M9 9.2 12 3.5l3 5.7" className="pawn-lines" />
    </>
  ),
};

export function Pawn({ pawn, color, size = 24, title }: { pawn?: string; color: string; size?: number | string; title?: string }) {
  const shape = SHAPES[pawn ?? ''] ?? <circle cx="12" cy="12" r="8" />;
  return (
    <svg className="pawn" viewBox="0 0 24 24" width={size} height={size} style={{ ['--pawn' as string]: color }} role="img" aria-label={title}>
      {title && <title>{title}</title>}
      <g className="pawn-body">{shape}</g>
    </svg>
  );
}
