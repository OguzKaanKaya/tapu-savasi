import { useState } from 'react';
import { Chat } from '../components/Chat';
import { KickButton } from '../components/KickButton';
import type { Connection } from '../useConnection';

export function Lobby({ conn }: { conn: Connection }) {
  const { room, me } = conn;
  const [autoAuction, setAutoAuction] = useState(true);
  if (!room) return null;
  const isHost = room.hostId === me;
  const online = room.players.filter((p) => p.connected).length;

  async function copyLink() {
    const url = `${location.origin}/?oda=${room!.code}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('Linki kopyala:', url);
    }
  }

  return (
    <main className="screen">
      <header className="bar">
        <h1>Oda {room.code}</h1>
        <button type="button" onClick={copyLink}>Davet linkini kopyala</button>
      </header>

      <section className="card">
        <h2>Oyuncular ({room.players.length}/6)</h2>
        <ul className="players">
          {room.players.map((p) => (
            <li key={p.id} className={p.connected ? '' : 'out'}>
              <i className="dot" style={{ background: p.color }} />
              <span className="pname">
                {p.name}
                {p.id === me && ' (sen)'}
                {p.id === room.hostId && ' · oda sahibi'}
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
          <button type="button" disabled={online < 2} onClick={() => conn.startGame(autoAuction)}>
            {online < 2 ? 'En az 2 oyuncu gerekli' : 'Oyunu başlat'}
          </button>
        ) : (
          <p className="muted">Oda sahibinin oyunu başlatması bekleniyor.</p>
        )}
      </section>

      <Chat messages={room.chat} onSend={conn.sendChat} />
    </main>
  );
}
