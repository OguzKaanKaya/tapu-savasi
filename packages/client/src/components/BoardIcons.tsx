import type { Square } from '@monopoly/shared';

/** Tahtadaki özel karelerin simgeleri (SVG, her ekranda aynı görünür). */
export function SquareIcon({ sq }: { sq: Square }) {
  switch (sq.kind) {
    case 'chance':
      return (
        <svg className="ico ico-chance" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="11" fill="#ff5fa8" />
          <path d="M8.6 9.2a3.4 3.4 0 1 1 5 3c-1 .6-1.6 1.2-1.6 2.4v.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="12" cy="18.6" r="1.6" fill="#fff" />
        </svg>
      );
    case 'chest':
      return (
        <svg className="ico ico-chest" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 10V8a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2z" fill="#ffb347" stroke="#7a4a10" strokeWidth="1.4" />
          <rect x="3" y="10" width="18" height="10" rx="1.6" fill="#f08c1e" stroke="#7a4a10" strokeWidth="1.4" />
          <rect x="10" y="8.5" width="4" height="5" rx="1" fill="#ffe08a" stroke="#7a4a10" strokeWidth="1.2" />
        </svg>
      );
    case 'tax':
      return (
        <svg className="ico ico-tax" viewBox="0 0 24 24" aria-hidden="true">
          <ellipse cx="12" cy="17" rx="8" ry="3" fill="#c99a1c" />
          <ellipse cx="12" cy="14" rx="8" ry="3" fill="#e8b92e" />
          <ellipse cx="12" cy="11" rx="8" ry="3" fill="#f5cf4a" />
          <ellipse cx="12" cy="8" rx="8" ry="3" fill="#ffe27a" stroke="#c99a1c" strokeWidth="1" />
          <text x="12" y="9.6" textAnchor="middle" fontSize="4.6" fontWeight="800" fill="#8a6408">₺</text>
        </svg>
      );
    case 'station':
      return (
        <svg className="ico ico-station" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="3" width="14" height="14" rx="3.5" fill="#cfd6e6" stroke="#4a5470" strokeWidth="1.3" />
          <rect x="7.3" y="5.6" width="9.4" height="5" rx="1" fill="#4a5470" />
          <circle cx="8.8" cy="14" r="1.3" fill="#4a5470" />
          <circle cx="15.2" cy="14" r="1.3" fill="#4a5470" />
          <path d="M8 17.5 6 21M16 17.5l2 3.5" stroke="#4a5470" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'utility':
      return sq.name.includes('Su') ? (
        <svg className="ico ico-water" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5C9 7 5.5 10.6 5.5 14.6a6.5 6.5 0 0 0 13 0C18.5 10.6 15 7 12 2.5z" fill="#4fb8f4" stroke="#1b6aa0" strokeWidth="1.3" />
          <path d="M9 14.5a3 3 0 0 0 3 3" stroke="#d9f1ff" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      ) : (
        <svg className="ico ico-power" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M13.5 2 5 13.5h6L9.8 22 19 10h-6.2z" fill="#ffd43b" stroke="#a87b00" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case 'go':
      return (
        <svg className="ico ico-go" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 12H5m0 0 5.5-5.5M5 12l5.5 5.5" fill="none" stroke="#5ee08f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'jail':
      return (
        <svg className="ico ico-jail" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" fill="#2a2449" stroke="#ffcf5c" strokeWidth="1.6" />
          {[7.5, 12, 16.5].map((x) => (
            <path key={x} d={`M${x} 3.5v17`} stroke="#ffcf5c" strokeWidth="1.8" />
          ))}
        </svg>
      );
    case 'parking':
      return (
        <svg className="ico ico-parking" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="4.5" fill="#2d7fe0" />
          <path d="M9 18V6.5h4a3.5 3.5 0 0 1 0 7H9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
        </svg>
      );
    case 'gotojail':
      return (
        <svg className="ico ico-gotojail" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 8.5 12 3l7 5.5" fill="#ff7a7f" stroke="#ff7a7f" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="5.5" y="9" width="13" height="11" rx="2" fill="none" stroke="#ff7a7f" strokeWidth="1.8" />
          <path d="M9.5 9.5v10M14.5 9.5v10" stroke="#ff7a7f" strokeWidth="1.8" />
        </svg>
      );
    default:
      return null;
  }
}
