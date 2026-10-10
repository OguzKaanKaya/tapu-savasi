import { useState } from 'react';
import { getSavedName, saveName } from '../socket';

export function Home({ onJoin }: { onJoin: (code: string | null, name: string) => Promise<string | null> }) {
  const [name, setName] = useState(getSavedName);
  const [code, setCode] = useState(() => (new URLSearchParams(location.search).get('oda') ?? '').toUpperCase());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Takma adını yaz');
    saveName(name.trim());
    setBusy(true);
    const err = await onJoin(code.trim() ? code.trim().toUpperCase() : null, name.trim());
    setBusy(false);
    if (err) setError(err);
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
    </main>
  );
}
