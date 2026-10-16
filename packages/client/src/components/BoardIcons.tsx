import type { Square } from '@monopoly/shared';

/** Tahtadaki özel karelerin simgeleri (SVG, her ekranda aynı görünür). */
export function SquareIcon({ sq }: { sq: Square }) {
  switch (sq.kind) {
    case 'chance':
      return (
        <svg className="ico ico-chance" viewBox="0 0 24 24" aria-hidden="true">
          {/* Daire yok, sadece renkli "?" ve nokta */}
          <path d="M7 7.8a5 5 0 1 1 7.3 4.5c-1.3.7-2 1.4-2 2.7v1" fill="none" stroke="#ff4fa0" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="11.8" cy="20.3" r="2.3" fill="#ff4fa0" />
        </svg>
      );
    case 'chest':
      return (
        <svg className="ico ico-chest" viewBox="0 0 24 24" aria-hidden="true">
          {/* Richup tarzı ahşap sandık + pirinç bantlar */}
          <path d="M2.6 10V8a4 4 0 0 1 4-4h10.8a4 4 0 0 1 4 4v2z" fill="#ffb347" stroke="#5c3607" strokeWidth="1.3" />
          <rect x="2.6" y="10" width="18.8" height="10.2" rx="1.6" fill="#e07b14" stroke="#5c3607" strokeWidth="1.3" />
          <path d="M2.6 13.6h18.8" stroke="#5c3607" strokeWidth="1" opacity="0.55" />
          <rect x="4.4" y="4" width="2.4" height="16.2" fill="#ffcc6b" stroke="#5c3607" strokeWidth="0.7" />
          <rect x="17.2" y="4" width="2.4" height="16.2" fill="#ffcc6b" stroke="#5c3607" strokeWidth="0.7" />
          <rect x="10" y="12" width="4" height="4.8" rx="0.8" fill="#5c3607" />
          <rect x="10.9" y="13.5" width="2.2" height="1.4" rx="0.3" fill="#ffe08a" />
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
          {/* Lokomotif + ışıltılı pencere; "Gar" (istasyon) teması */}
          <rect x="4" y="4" width="16" height="14" rx="3" fill="#eef1f8" stroke="#2d3550" strokeWidth="1.3" />
          <rect x="6" y="6.4" width="12" height="4.4" rx="0.8" fill="#2d3550" />
          <rect x="7.2" y="7.4" width="2.4" height="2.4" rx="0.3" fill="#9cd7ff" />
          <rect x="14.4" y="7.4" width="2.4" height="2.4" rx="0.3" fill="#9cd7ff" />
          <rect x="6" y="12" width="12" height="4" rx="0.8" fill="#2d3550" opacity="0.75" />
          <circle cx="8.4" cy="19.2" r="1.9" fill="#2d3550" />
          <circle cx="15.6" cy="19.2" r="1.9" fill="#2d3550" />
          <path d="M4.4 18.2 2.6 21.4M19.6 18.2l1.8 3.2" stroke="#2d3550" strokeWidth="1.4" strokeLinecap="round" />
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
          {/* Dolu yeşil çember + beyaz ok, Richup "GO" tarzı */}
          <circle cx="12" cy="12" r="10.5" fill="#2fbf71" />
          <circle cx="12" cy="12" r="10.5" fill="none" stroke="#1a9050" strokeWidth="1" />
          <path d="M19 12H6.5m0 0 4.5-4.5M6.5 12l4.5 4.5" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'jail':
      return (
        <svg className="ico ico-jail" viewBox="0 0 24 24" aria-hidden="true">
          {/* Richup tarzı: parmaklıklı pencere, sarı */}
          <rect x="3" y="2.5" width="18" height="19" rx="1.6" fill="#1c1838" />
          <rect x="4.4" y="4" width="15.2" height="16" rx="0.6" fill="#2a2449" />
          {[6.6, 10.4, 14.2, 18.0].map((x, i) => (
            <path key={i} d={`M${x} 4v16`} stroke="#ffcf5c" strokeWidth="1.6" strokeLinecap="round" />
          ))}
          <path d="M4.4 11h15.2" stroke="#ffcf5c" strokeWidth="1.2" opacity="0.7" />
        </svg>
      );
    case 'parking':
      return (
        <svg className="ico ico-parking" viewBox="0 0 24 24" aria-hidden="true">
          {/* Mavi yuvarlatılmış kare + beyaz P harfi */}
          <rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="#2d7fe0" stroke="#1958a8" strokeWidth="0.9" />
          <path d="M9 18V6.5h4a3.5 3.5 0 0 1 0 7H9" fill="none" stroke="#ffffff" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'gotojail':
      return (
        <svg className="ico ico-gotojail" viewBox="0 0 24 24" aria-hidden="true">
          {/* Hapis kafesiyle aynı çizgi dili, mercan renkte; soldan kafese giren ok = hapse gönder */}
          <rect x="6" y="3" width="16" height="18.5" rx="1.6" fill="#1c1838" />
          <rect x="7.3" y="4.4" width="13.4" height="15.7" rx="0.6" fill="#2a2449" />
          {[9.6, 12.8, 16.0, 19.2].map((x) => (
            <path key={x} d={`M${x} 4.4v15.7`} stroke="#ff6b6b" strokeWidth="1.6" strokeLinecap="round" />
          ))}
          <path d="M7.3 11.2h13.4" stroke="#ff6b6b" strokeWidth="1.2" opacity="0.7" />
          {/* ok: koyu kontur + beyaz çizgi, küçük ekranda da seçilsin */}
          <path d="M1.6 7.2h8.2m0 0-2.6-2.6m2.6 2.6-2.6 2.6" fill="none" stroke="#0e0a1f" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M1.6 7.2h8.2m0 0-2.6-2.6m2.6 2.6-2.6 2.6" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return null;
  }
}
