/** Arsa üzerindeki yapılar: yeşil çatılı evler ya da kırmızı otel (küçük SVG simgeler). */
export function House() {
  return (
    <svg className="bld house-svg" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 2.2 1.8 9.4h2.6V18h11.2V9.4h2.6z" fill="#2fbf71" stroke="#0d5c33" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M10 2.2 1.8 9.4h2.6L10 4.6l5.6 4.8h2.6z" fill="#7cf0ad" opacity=".55" />
      <rect x="8.2" y="12" width="3.6" height="6" rx=".6" fill="#0d5c33" />
    </svg>
  );
}

export function Hotel() {
  return (
    <svg className="bld hotel-svg" viewBox="0 0 34 22" aria-hidden="true">
      <rect x="2" y="5" width="30" height="16" rx="2" fill="#e5484d" stroke="#7a1418" strokeWidth="1.3" />
      <path d="M1 6.5 17 1l16 5.5z" fill="#ff8a8e" stroke="#7a1418" strokeWidth="1.1" strokeLinejoin="round" />
      {[6, 12, 22, 28].map((x) => (
        <rect key={x} x={x - 1.8} y="9" width="3.6" height="3.6" rx=".6" fill="#ffe8a3" />
      ))}
      <rect x="14.5" y="13" width="5" height="8" rx=".8" fill="#7a1418" />
      <text x="17" y="11.2" textAnchor="middle" fontSize="5.2" fontWeight="800" fill="#fff">H</text>
    </svg>
  );
}

/** Kare şeridinde gösterilecek yapılar. */
export function Buildings({ houses }: { houses: number }) {
  if (houses <= 0) return null;
  if (houses >= 5) return <Hotel />;
  return (
    <>
      {Array.from({ length: houses }, (_, i) => (
        <House key={i} />
      ))}
    </>
  );
}
