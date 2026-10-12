import { useState } from 'react';
import { getSavedName, saveName } from '../socket';
import { LAST_KEY } from '../useConnection';

function readLast(): string | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    const v = raw ? (JSON.parse(raw) as { code: string; at: number }) : null;
    return v && Date.now() - v.at < 14 * 24 * 3600 * 1000 ? v.code : null;
  } catch {
    return null;
  }
}

export function Home({ onJoin }: { onJoin: (code: string | null, name: string) => Promise<string | null> }) {
  const [name, setName] = useState(getSavedName);
  const [code, setCode] = useState(() => (new URLSearchParams(location.search).get('oda') ?? '').toUpperCase());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(readLast);

  async function go(roomCode: string) {
    if (!name.trim()) return setError('Takma adını yaz');
    saveName(name.trim());
    setError('');
    setBusy(true);
    const err = await onJoin(roomCode.trim() ? roomCode.trim().toUpperCase() : null, name.trim());
    setBusy(false);
    if (err) {
      setError(err);
      if (err === 'Oda bulunamadı') {
        try {
          localStorage.removeItem(LAST_KEY);
        } catch {
          /* önemli değil */
        }
        setLast(null);
      }
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void go(code);
  }

  return (
    <main className="screen">
      <h1>Monopoly</h1>
      <form onSubmit={submit} className="card">
        <label>
          Takma adın
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoFocus />
        </label>
        <label>
          Oda kodu (boş bırakırsan yeni oda açılır)
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={12}
            autoCapitalize="characters"
          />
        </label>
        <button type="submit" disabled={busy}>
          {code.trim() ? 'Odaya katıl' : 'Oda kur'}
        </button>
        {error && <p className="error">{error}</p>}
      </form>
      {last && (
        <section className="card">
          <p className="muted">Son odan: <b>{last}</b></p>
          <button type="button" className="secondary" disabled={busy} onClick={() => void go(last)}>
            Son odaya geri dön
          </button>
        </section>
      )}
    </main>
  );
}
