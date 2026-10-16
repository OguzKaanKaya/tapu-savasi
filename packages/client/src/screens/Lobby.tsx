import { PAWNS, PAWN_NAMES } from '@monopoly/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Chat } from '../components/Chat';
import { KickButton } from '../components/KickButton';
import { LeaveButton } from '../components/LeaveButton';
import { Pawn } from '../components/Pawn';
import { ScoreTable } from '../components/GameSummary';
import { copyInvite } from '../invite';
import type { Connection, LobbySettings } from '../useConnection';

type SettingKey = 'startingCash' | 'passGoBonus' | 'jailFine' | 'auctionSeconds';

const ico = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);
const ICONS: Record<SettingKey, ReactNode> = {
  startingCash: ico(
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.6" />
    </>,
  ),
  passGoBonus: ico(<path d="M4 12h13m0 0-4.5-4.5M17 12l-4.5 4.5M20 5v14" />),
  jailFine: ico(
    <>
      <rect x="4" y="3.5" width="16" height="17" rx="2" />
      <path d="M9 3.5v17M15 3.5v17" />
    </>,
  ),
  auctionSeconds: ico(
    <>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 9.5V13l2.5 2M9.5 2.5h5" />
    </>,
  ),
};

const SETTING_FIELDS: { key: SettingKey; label: string; min: number; max: number; unit?: string }[] = [
  { key: 'startingCash', label: 'Başlangıç parası', min: 100, max: 100000 },
  { key: 'passGoBonus', label: 'Maaş', min: 0, max: 10000 },
  { key: 'jailFine', label: 'Hapis cezası', min: 0, max: 10000 },
  { key: 'auctionSeconds', label: 'Açık artırma süresi', min: 5, max: 120, unit: 'sn' },
];

const MAX_PLAYERS = 6;

function Toggle({ on, disabled, label, onChange }: { on: boolean; disabled: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`lb-toggle${on ? ' on' : ''}`}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span className="lb-toggle-label">{label}</span>
      <span className="lb-switch" aria-hidden="true">
        <i />
      </span>
    </button>
  );
}

export function Lobby({ conn }: { conn: Connection }) {
  const { room, me } = conn;
  const [values, setValues] = useState<Record<SettingKey, string> | null>(null);
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const sendTimer = useRef<number | null>(null);

  // Sunucudaki ayarları oda sahibinin düzenleme kutularına bir kez al
  useEffect(() => {
    if (room && !values) {
      setValues(Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, String(room.settings[f.key])])) as Record<SettingKey, string>);
    }
  }, [room, values]);

  if (!room) return null;
  const isHost = room.hostId === me;
  const self = room.players.find((p) => p.id === me);
  const here = room.players.filter((p) => p.connected);
  const readyCount = here.filter((p) => p.ready).length;
  const allReady = here.length >= 2 && readyCount === here.length;
  const s = room.settings;

  const bad = values
    ? SETTING_FIELDS.find((f) => {
        const n = Number(values[f.key]);
        return !Number.isInteger(n) || n < f.min || n > f.max;
      })
    : undefined;

  function push(next: LobbySettings) {
    if (sendTimer.current) window.clearTimeout(sendTimer.current);
    sendTimer.current = window.setTimeout(() => conn.setSettings(next), 400);
  }

  function editValue(key: SettingKey, v: string) {
    if (!values) return;
    const nv = { ...values, [key]: v };
    setValues(nv);
    const n = Number(v);
    const f = SETTING_FIELDS.find((x) => x.key === key)!;
    if (Number.isInteger(n) && n >= f.min && n <= f.max) push({ ...s, [key]: n });
  }

  const flash = (set: (v: boolean) => void) => {
    set(true);
    window.setTimeout(() => set(false), 1500);
  };

  return (
    <main className="lobby2">
      <div className="home-bg" aria-hidden="true">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>

      <div className="lb-wrap">
        {/* Üst bar */}
        <header className="lb-top">
          <div className="lb-top-row">
            <LeaveButton inProgress={false} onLeave={conn.leave} />
            <button
              type="button"
              className="lb-code"
              title="Kodu kopyala"
              onClick={() => {
                void navigator.clipboard?.writeText(room.code).catch(() => undefined);
                flash(setCodeCopied);
              }}
            >
              <small>{codeCopied ? 'Kopyalandı ✓' : 'Oda'}</small>
              <b>{room.code}</b>
            </button>
            <button
              type="button"
              className={`lb-invite${copied ? ' done' : ''}`}
              onClick={() => {
                void copyInvite(room.code);
                flash(setCopied);
              }}
            >
              {copied ? 'Kopyalandı ✓' : 'Davet linkini kopyala'}
            </button>
          </div>
          <p className="lb-sub">
            {room.players.length}/{MAX_PLAYERS} oyuncu · {readyCount}/{here.length} hazır
          </p>
        </header>

        <div className="lb-cols">
          <div className="lb-col">
            {/* Oyuncular */}
            <section className="lb-card">
              <h2 className="lb-title">Oyuncular</h2>
              <ul className="lb-players">
                {room.players.map((p) => {
                  const status = !p.connected ? 'off' : p.ready ? 'ready' : 'wait';
                  return (
                    <li key={p.id} className={`lb-player ${status}${p.id === me ? ' me' : ''}`} style={{ ['--pc' as string]: p.color }}>
                      <i className="lb-avatar">
                        <Pawn pawn={p.pawn} color="#ffffff" size="100%" />
                      </i>
                      <span className="lb-name">
                        {p.name}
                        {p.id === room.hostId && (
                          <span className="lb-crown" title="Oda sahibi">
                            ♛
                          </span>
                        )}
                        {p.id === me && <em>sen</em>}
                      </span>
                      {isHost && p.id !== me && <KickButton name={p.name} inGame={false} onKick={() => conn.kick(p.id)} />}
                      <span className={`lb-status ${status}`}>{status === 'off' ? 'Koptu' : status === 'ready' ? 'Hazır ✓' : 'Bekliyor'}</span>
                    </li>
                  );
                })}
                {Array.from({ length: Math.max(0, MAX_PLAYERS - room.players.length) }, (_, i) => (
                  <li key={`empty-${i}`} className="lb-player empty">
                    <i className="lb-avatar" />
                    <span className="lb-name">Bekleniyor…</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Piyon seç */}
            <section className="lb-card">
              <h2 className="lb-title">Piyon seç</h2>
              <div className="lb-pawns">
                {PAWNS.map((pw) => {
                  const owner = room.players.find((p) => p.pawn === pw);
                  const mine = owner?.id === me;
                  const taken = !!owner && !mine;
                  return (
                    <button
                      key={pw}
                      type="button"
                      className={`lb-pawn${mine ? ' mine' : ''}${taken ? ' taken' : ''}`}
                      disabled={taken || !!self?.ready}
                      title={taken ? `${owner!.name} seçti` : PAWN_NAMES[pw]}
                      style={{ ['--pc' as string]: owner?.color ?? self?.color ?? '#9b94c4' }}
                      onClick={() => conn.setPawn(pw)}
                    >
                      <span className="lb-pawn-ico">
                        <Pawn pawn={pw} color={mine ? owner!.color : taken ? '#6f6894' : '#d9d3f5'} size="100%" />
                      </span>
                      <small>{taken ? owner!.name : PAWN_NAMES[pw]}</small>
                      {taken && <i className="lb-taken-dot" style={{ background: owner!.color }} />}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="lb-col">
            {/* Ayarlar */}
            <section className={`lb-card lb-settings${settingsOpen ? ' open' : ''}${isHost ? '' : ' readonly'}`}>
              <button type="button" className="lb-title lb-collapse" onClick={() => setSettingsOpen((v) => !v)} aria-expanded={settingsOpen}>
                <span>Ayarlar</span>
                {!isHost && (
                  <svg className="lb-lock" viewBox="0 0 24 24" aria-label="Sadece oda sahibi değiştirir">
                    <rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor" />
                    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2" />
                  </svg>
                )}
                <span className="lb-chevron" aria-hidden="true">
                  ▾
                </span>
              </button>
              <div className="lb-set-body">
                <div className="lb-toggles">
                  <Toggle on={s.autoAuction} disabled={!isHost} label="Açık artırma" onChange={(v) => conn.setSettings({ ...s, autoAuction: v })} />
                  <Toggle on={s.groupCards} disabled={!isHost} label="Grup kartları (+13)" onChange={(v) => conn.setSettings({ ...s, groupCards: v })} />
                </div>
                <div className="lb-fields">
                  {SETTING_FIELDS.map((f) => (
                    <label key={f.key} className="lb-field">
                      <span className="lb-field-label">{f.label}</span>
                      <span className="lb-field-box">
                        <span className="lb-field-ico">{ICONS[f.key]}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={f.min}
                          max={f.max}
                          readOnly={!isHost}
                          tabIndex={isHost ? 0 : -1}
                          value={isHost && values ? values[f.key] : String(s[f.key])}
                          onChange={(e) => isHost && editValue(f.key, e.target.value)}
                        />
                        {f.unit && <span className="lb-unit">{f.unit}</span>}
                      </span>
                    </label>
                  ))}
                </div>
                {isHost && bad && <p className="lb-error">{`${bad.label}: ${bad.min}–${bad.max} arası tam sayı`}</p>}
              </div>
            </section>

            {/* Sohbet */}
            <section className="lb-card lb-chat">
              <h2 className="lb-title">Sohbet</h2>
              <Chat messages={room.chat} onSend={conn.sendChat} myName={self?.name ?? ''} />
            </section>

            {(room.scores?.length ?? 0) > 0 && (
              <section className="lb-card lb-scores">
                <h2 className="lb-title">Skor tablosu</h2>
                <ScoreTable scores={room.scores!} />
              </section>
            )}
          </div>
        </div>

        {/* Hazırım */}
        <div className="lb-ready">
          <div className="lb-ready-info">
            {here.length < 2 ? (
              <span>En az 2 oyuncu lazım</span>
            ) : allReady ? (
              <span className="lb-starting">Oyun başlıyor…</span>
            ) : (
              <>
                <span>
                  {readyCount}/{here.length} hazır
                </span>
                <span className="lb-progress">
                  <i style={{ width: `${(readyCount / here.length) * 100}%` }} />
                </span>
              </>
            )}
          </div>
          <button type="button" className={`lb-ready-btn${self?.ready ? ' on' : ''}`} onClick={() => conn.setReady(!self?.ready)}>
            {self?.ready ? 'Hazırım ✓' : 'Hazırım'}
          </button>
        </div>
      </div>
    </main>
  );
}
