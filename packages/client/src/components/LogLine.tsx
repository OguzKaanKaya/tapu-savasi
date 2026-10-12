/** Günlük satırı: sonundaki "#takasN" işaretini "Takası gör" bağlantısına çevirir. */
export function LogLine({ text, onOpenTrade }: { text: string; onOpenTrade?: (id: number) => void }) {
  const m = /\s?#takas(\d+)$/.exec(text);
  if (!m) return <>{text}</>;
  const id = Number(m[1]);
  return (
    <>
      {text.slice(0, m.index)}{' '}
      {onOpenTrade ? (
        <button type="button" className="log-link" onClick={() => onOpenTrade(id)}>
          Takası gör
        </button>
      ) : null}
    </>
  );
}
