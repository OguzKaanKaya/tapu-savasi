import { useState } from 'react';

/** Oda sahibine görünen "At" butonu; iki adımlı onay ister. */
export function KickButton({ name, inGame, onKick }: { name: string; inGame: boolean; onKick: () => void }) {
  const [sure, setSure] = useState(false);
  if (!sure) {
    return (
      <button type="button" className="secondary tiny" onClick={() => setSure(true)}>
        At
      </button>
    );
  }
  return (
    <span className="kick-confirm">
      <span className="small">
        {name} atılsın mı?{inGame ? ' Oyundan elenir (iflas kuralı).' : ''}
      </span>
      <button
        type="button"
        className="danger tiny"
        onClick={() => {
          onKick();
          setSure(false);
        }}
      >
        Evet, at
      </button>
      <button type="button" className="secondary tiny" onClick={() => setSure(false)}>
        Vazgeç
      </button>
    </span>
  );
}
