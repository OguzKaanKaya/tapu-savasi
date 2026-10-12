import { useState } from 'react';
import { Chat } from '../components/Chat';
import { LeaveButton } from '../components/LeaveButton';
import { copyInvite } from '../invite';
import { KickButton } from '../components/KickButton';
import type { Connection } from '../useConnection';

type SettingKey = 'startingCash' | 'passGoBonus' | 'jailFine' | 'auctionSeconds';
const SETTING_FIELDS: { key: SettingKey; label: string; def: number; min: number; max: number }[] = [
  { key: 'startingCash', label: 'Başlangıç parası', def: 1500, min: 100, max: 100000 },
  { key: 'passGoBonus', label: 'Başlangıç maaşı', def: 200, min: 0, max: 10000 },
  { key: 'jailFine', label: 'Hapis cezası', def: 50, min: 0, max: 10000 },
  { key: 'auctionSeconds', label: 'Açık artırma süresi (sn)', def: 10, min: 5, max: 120 },
];

export function Lobby({ conn }: { conn: Connection }) {
  const { room, me } = conn;
  const [autoAuction, setAutoAuction] = useState(true);
  const [values, setValues] = useState<Record<SettingKey, string>>(() =>
    Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, String(f.def)])) as Record<SettingKey, string>,
  );
  const bad = SETTING_FIELDS.find((f) => {
    const n = Number(values[f.key]);
    return !Number.isInteger(n) || n < f.min || n > f.max;
  });
  const invalid = bad ? `${bad.label}: ${bad.min} ile ${bad.max} arasında tam sayı olmalı` : '';
  if (!room) return null;
  const isHost = room.hostId === me;
  const online = room.players.filter((p) => p.connected).length;


  return (
    <main className="screen">
      <header className="bar">
        <h1>Oda {room.code}</h1>
        <LeaveButton inProgress={false} onLeave={conn.leave} />
        <button type="button" onClick={() => void copyInvite(room.code)}>Davet linkini kopyala</button>
      </header>

      <section className="card">
        <h2>Oyuncular ({room.players.length}/6)</h2>
        <ul className="players">
          {room.players.map((p) => (
            <li key={p.id} className={p.connected ? '' : 'out'}>
              <i className="avatar" style={{ background: p.color }}>{p.name.slice(0, 1).toLocaleUpperCase('tr')}</i>
              <span className="pname">
                {p.name}
                {p.id === me && ' (sen)'}
                {p.id === room.hostId && <span className="crown" title="Oda sahibi"> ♛</span>}
              </span>
              <span className="chips">{!p.connected && <em>çevrimdışı</em>}</span>
              {isHost && p.id !== me && <KickButton name={p.name} inGame={false} onKick={() => conn.kick(p.id)} />}
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Oyun ayarları</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={autoAuction}
            onChange={(e) => setAutoAuction(e.target.checked)}
            disabled={!isHost}
          />
          Almayan arsa açık artırmaya çıksın (oyun başlayınca değişmez)
        </label>
        {isHost ? (
          <>
            <div className="settings-grid">
              {SETTING_FIELDS.map((f) => (
                <label key={f.key}>
                  {f.label}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={f.min}
                    max={f.max}
                    value={values[f.key]}
                    onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            {invalid && <p className="error">{invalid}</p>}
            <button
              type="button"
              disabled={online < 2 || !!invalid}
              onClick={() =>
                conn.startGame({
                  autoAuction,
                  ...Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, Number(values[f.key])])),
                })
              }
            >
              {online < 2 ? 'En az 2 oyuncu gerekli' : 'Oyunu başlat'}
            </button>
          </>
        ) : (
          <p className="muted">Oda sahibi ayarları seçip oyunu başlatacak.</p>
        )}
      </section>

      <section className="panel tabs-panel lobby-chat">
        <h2 className="panel-title chat-title">Sohbet</h2>
        <Chat messages={room.chat} onSend={conn.sendChat} />
      </section>
    </main>
  );
}
