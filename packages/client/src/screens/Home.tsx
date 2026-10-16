import { PAWNS } from '@monopoly/shared';
import { useState, type ReactNode } from 'react';
import { getSavedName, saveName } from '../socket';
import { LAST_KEY } from '../useConnection';
import { Hotel, House } from '../components/Buildings';
import { Pawn } from '../components/Pawn';

function readLast(): string | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    const v = raw ? (JSON.parse(raw) as { code: string; at: number }) : null;
    return v && Date.now() - v.at < 14 * 24 * 3600 * 1000 ? v.code : null;
  } catch {
    return null;
  }
}

/** Sade zar simgesi (arka plan ve logo için). */
function DieIcon({ pips = [0, 4, 8] }: { pips?: number[] }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#fff" />
      {pips.map((i) => (
        <circle key={i} cx={6.5 + (i % 3) * 5.5} cy={6.5 + Math.floor(i / 3) * 5.5} r="1.9" fill="#1c1838" />
      ))}
    </svg>
  );
}

/** Arka planda yavaşça süzülen silik öğeler: konum (%), boyut (px), süre (sn), gecikme (sn). */
const FLOATERS: { el: ReactNode; x: number; y: number; s: number; d: number; delay: number }[] = [
  { el: <Pawn pawn={PAWNS[0]} color="#fff" size="100%" />, x: 8, y: 14, s: 64, d: 26, delay: 0 },
  { el: <DieIcon pips={[0, 2, 4, 6, 8]} />, x: 84, y: 10, s: 54, d: 30, delay: -6 },
  { el: <Pawn pawn={PAWNS[2]} color="#fff" size="100%" />, x: 78, y: 70, s: 70, d: 28, delay: -12 },
  { el: <House />, x: 14, y: 76, s: 46, d: 24, delay: -4 },
  { el: <DieIcon pips={[0, 8]} />, x: 46, y: 88, s: 40, d: 22, delay: -9 },
  { el: <Pawn pawn={PAWNS[4]} color="#fff" size="100%" />, x: 90, y: 42, s: 50, d: 32, delay: -15 },
  // telefonda gizlenenler
  { el: <Hotel />, x: 30, y: 6, s: 60, d: 34, delay: -3 },
  { el: <Pawn pawn={PAWNS[5]} color="#fff" size="100%" />, x: 4, y: 46, s: 52, d: 29, delay: -18 },
  { el: <Pawn pawn={PAWNS[9]} color="#fff" size="100%" />, x: 62, y: 18, s: 44, d: 27, delay: -21 },
  { el: <DieIcon pips={[0, 2, 3, 5, 6, 8]} />, x: 66, y: 82, s: 48, d: 31, delay: -11 },
  { el: <Pawn pawn={PAWNS[7]} color="#fff" size="100%" />, x: 24, y: 58, s: 42, d: 25, delay: -7 },
  { el: <House />, x: 94, y: 88, s: 38, d: 23, delay: -14 },
];

export function Home({ onJoin }: { onJoin: (code: string | null, name: string) => Promise<string | null> }) {
  const [name, setName] = useState(getSavedName);
  const [code, setCode] = useState(() => (new URLSearchParams(location.search).get('oda') ?? '').toUpperCase());
  const [mode, setMode] = useState<'create' | 'join'>(() => (code ? 'join' : 'create'));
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
    void go(mode === 'join' ? code : '');
  }

  const joining = mode === 'join';
  const ready = !!name.trim() && (!joining || !!code.trim());

  return (
    <main className="home">
      <div className="home-bg" aria-hidden="true">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
        {FLOATERS.map((f, i) => (
          <span
            key={i}
            className="floater"
            style={{
              left: `${f.x}%`,
              top: `${f.y}%`,
              width: f.s,
              height: f.s,
              animationDuration: `${f.d}s`,
              animationDelay: `${f.delay}s`,
            }}
          >
            {f.el}
          </span>
        ))}
      </div>

      <div className="home-col">
        <header className="home-logo">
          <span className="logo-die">
            <DieIcon pips={[0, 2, 4, 6, 8]} />
          </span>
          <h1>TAPU SAVAŞI</h1>
          <p>Arkadaşlarınla oyna</p>
        </header>

        <form onSubmit={submit} className="home-card">
          <label className="home-field">
            <span className="sr-only">Takma adın</span>
            <svg className="field-ico" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={20}
              placeholder="Takma adın"
              autoFocus
            />
          </label>

          <div className="home-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={!joining} className={!joining ? 'on' : ''} onClick={() => setMode('create')}>
              Oda kur
            </button>
            <button type="button" role="tab" aria-selected={joining} className={joining ? 'on' : ''} onClick={() => setMode('join')}>
              Odaya katıl
            </button>
          </div>

          <div className={`code-wrap${joining ? ' open' : ''}`}>
            <div className="code-in">
              <input
                className="code-input"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={12}
                autoCapitalize="characters"
                placeholder="ODA KODU"
                aria-label="Oda kodu"
                tabIndex={joining ? 0 : -1}
              />
            </div>
          </div>

          <button type="submit" className="home-go" disabled={busy || !ready}>
            {busy ? 'Bağlanıyor…' : joining ? 'Odaya katıl' : 'Oda kur'}
          </button>
          {error && <p className="home-error">{error}</p>}
        </form>

        {last && (
          <section className="home-card home-last">
            <div>
              <small>Son odan</small>
              <b>{last}</b>
            </div>
            <button type="button" className="home-back" disabled={busy} onClick={() => void go(last)}>
              Geri dön
            </button>
          </section>
        )}

        <footer className="home-foot">Arkadaşlarınla linkle oyna</footer>
      </div>
    </main>
  );
}
