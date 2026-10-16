import { PAWNS, PAWN_NAMES } from '@monopoly/shared';
import { useEffect, useRef, useState } from 'react';
import { Chat } from '../components/Chat';
import { KickButton } from '../components/KickButton';
import { LeaveButton } from '../components/LeaveButton';
import { Pawn } from '../components/Pawn';
import { ScoreTable } from '../components/GameSummary';
import { copyInvite } from '../invite';
import { money } from '../theme';
import type { Connection, LobbySettings } from '../useConnection';

type SettingKey = 'startingCash' | 'passGoBonus' | 'jailFine' | 'auctionSeconds';
const SETTING_FIELDS: { key: SettingKey; label: string; min: number; max: number }[] = [
  { key: 'startingCash', label: 'Başlangıç parası', min: 100, max: 100000 },
  { key: 'passGoBonus', label: 'Başlangıç maaşı', min: 0, max: 10000 },
  { key: 'jailFine', label: 'Hapis cezası', min: 0, max: 10000 },
  { key: 'auctionSeconds', label: 'Açık artırma süresi (sn)', min: 5, max: 120 },
];

export function Lobby({ conn }: { conn: Connection }) {
  const { room, me } = conn;
  const [values, setValues] = useState<Record<SettingKey, string> | null>(null);
  const [copied, setCopied] = useState(false);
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

  return (
    <main className="screen lobby">
      <header className="bar">
        <LeaveButton inProgress={false} onLeave={conn.leave} />
        <h1>Oda {room.code}</h1>
        <button
          type="button"
          onClick={() => {
            void copyInvite(room.code);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? 'Kopyalandı' : 'Davet linkini kopyala'}
        </button>
      </header>

      <section className="panel">
        <h2 className="panel-title left">
          Oyuncular ({room.players.length}/6) · {readyCount}/{here.length} hazır
        </h2>
        <ul className="lobby-players">
          {room.players.map((p) => (
            <li key={p.id} className={[p.connected ? '' : 'out', p.ready ? 'is-ready' : ''].join(' ')}>
              <i className="pawn-badge" style={{ ['--pc' as string]: p.color }}>
                <Pawn pawn={p.pawn} color={p.color} size={20} />
              </i>
              <span className="pname">
                {p.name}
                {p.id === me && ' (sen)'}
                {p.id === room.hostId && <span className="crown" title="Oda sahibi"> ♛</span>}
              </span>
              <span className={p.ready ? 'ready-badge on' : 'ready-badge'}>
                {!p.connected ? 'çevrimdışı' : p.ready ? 'Hazır' : 'Bekliyor'}
              </span>
              {isHost && p.id !== me && <KickButton name={p.name} inGame={false} onKick={() => conn.kick(p.id)} />}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2 className="panel-title left">Piyonunu seç</h2>
        <div className="pawn-grid">
          {PAWNS.map((pw) => {
            const owner = room.players.find((p) => p.pawn === pw);
            const mine = owner?.id === me;
            const taken = !!owner && !mine;
            return (
              <button
                key={pw}
                type="button"
                className={`pawn-pick${mine ? ' mine' : ''}`}
                disabled={taken || !!self?.ready}
                title={taken ? `${owner!.name} seçti` : PAWN_NAMES[pw]}
                style={{ ['--pc' as string]: owner?.color ?? '#6b6394' }}
                onClick={() => conn.setPawn(pw)}
              >
                <Pawn pawn={pw} color={owner?.color ?? self?.color ?? '#9b94c4'} size={34} />
                <small>{taken ? owner!.name : PAWN_NAMES[pw]}</small>
              </button>
            );
          })}
        </div>
        {self?.ready && <p className="muted small center-text">Piyon değiştirmek için önce hazır durumunu kaldır.</p>}
      </section>

      <section className="panel">
        <h2 className="panel-title left">Oyun ayarları {isHost ? '' : '(oda sahibi belirler)'}</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={s.autoAuction}
            disabled={!isHost}
            onChange={(e) => conn.setSettings({ ...s, autoAuction: e.target.checked })}
          />
          Almayan arsa açık artırmaya çıksın (oyun başlayınca değişmez)
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={s.groupCards}
            disabled={!isHost}
            onChange={(e) => conn.setSettings({ ...s, groupCards: e.target.checked })}
          />
          Grup kartları da desteye girsin (13 eğlenceli ek kart)
        </label>
        {isHost && values ? (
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
                  onChange={(e) => editValue(f.key, e.target.value)}
                />
              </label>
            ))}
          </div>
        ) : (
          <div className="settings-read">
            <span>Başlangıç parası <b>{money(s.startingCash)}</b></span>
            <span>Maaş <b>{money(s.passGoBonus)}</b></span>
            <span>Hapis cezası <b>{money(s.jailFine)}</b></span>
            <span>Açık artırma <b>{s.auctionSeconds} sn</b></span>
          </div>
        )}
        {bad && <p className="error">{`${bad.label}: ${bad.min} ile ${bad.max} arasında tam sayı olmalı`}</p>}
        {isHost && <p className="muted small">Ayarı değiştirirsen diğer oyuncuların "hazır" durumu sıfırlanır.</p>}
      </section>

      <section className="panel ready-panel">
        <button
          type="button"
          className={self?.ready ? 'ready-btn on' : 'ready-btn'}
          onClick={() => conn.setReady(!self?.ready)}
        >
          {self?.ready ? 'Hazırım ✓ (geri al)' : 'Hazırım'}
        </button>
        <p className="muted small center-text">
          {here.length < 2
            ? 'En az 2 oyuncu gerekli. Davet linkini arkadaşlarına gönder.'
            : `Herkes hazır olunca oyun kendiliğinden başlar (${readyCount}/${here.length} hazır).`}
        </p>
      </section>

      {(room.scores?.length ?? 0) > 0 && (
        <section className="panel">
          <h2 className="panel-title left">Skor tablosu</h2>
          <ScoreTable scores={room.scores!} />
        </section>
      )}

      <section className="panel tabs-panel lobby-chat">
        <h2 className="panel-title chat-title">Sohbet</h2>
        <Chat messages={room.chat} onSend={conn.sendChat} />
      </section>
    </main>
  );
}
