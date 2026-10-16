import { BOARD, isOwnable, nothingToSell, type GameState } from '@monopoly/shared';
import { useEffect, useState } from 'react';
import { check, type ClientAction } from '../legal';
import { money } from '../theme';

interface Props {
  game: GameState;
  me: string;
  auctionEndsAt: number | null;
  act: (a: ClientAction) => void;
}

function useCountdown(endsAt: number | null): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(t);
  }, [endsAt]);
  return endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0;
}

/** Oyuncunun toplam varlığı: nakit + arsa (ipotekliyse ipotek değeri kadar az) + ev/otel maliyeti. */
function netWorth(game: GameState, id: string): number {
  const p = game.players.find((x) => x.id === id);
  if (!p || p.bankrupt) return 0;
  let total = p.cash;
  for (const prop of Object.values(game.properties)) {
    if (prop.ownerId !== id) continue;
    const sq = BOARD[prop.squareId]!;
    if (!isOwnable(sq)) continue;
    total += prop.mortgaged ? Math.ceil(sq.price / 2) : sq.price;
    if (sq.kind === 'property') total += prop.houses * sq.houseCost;
  }
  return total;
}

function WinnerCard({ game, me }: { game: GameState; me: string }) {
  const winner = game.players.find((p) => p.id === game.winnerId);
  const order = [
    ...(winner ? [winner.id] : []),
    ...[...(game.eliminated ?? [])].reverse(),
    ...game.players.filter((p) => p.id !== winner?.id && !(game.eliminated ?? []).includes(p.id)).map((p) => p.id),
  ];
  const owned = winner ? Object.values(game.properties).filter((p) => p.ownerId === winner.id) : [];
  const buildings = owned.reduce((n, p) => n + p.houses, 0);
  return (
    <div className="card winner">
      <div className="trophy" aria-hidden="true">★</div>
      <h2>{winner?.id === me ? 'Kazandın!' : `${winner?.name ?? '?'} kazandı!`}</h2>
      {winner && (
        <p className="muted">
          Nakit {money(winner.cash)} · {owned.length} arsa · {buildings} ev/otel · toplam varlık {money(netWorth(game, winner.id))} ·{' '}
          {game.rollSeq ?? 0} zar atışı
        </p>
      )}
      <ol className="ranking">
        {order.map((id, i) => {
          const p = game.players.find((x) => x.id === id)!;
          return (
            <li key={id}>
              <span className="rank">{i + 1}.</span>
              <i className="dot" style={{ background: p.color }} />
              <span>
                {p.name}
                {id === me && ' (sen)'}
              </span>
              <span className="muted small">{i === 0 ? 'kazanan' : 'elendi'}</span>
            </li>
          );
        })}
      </ol>
      <p className="muted small">Oda sahibi yeni oyun başlatabilir. Sol üstten ana menüye dönebilirsin.</p>
    </div>
  );
}

export function ActionBar({ game, me, auctionEndsAt, act }: Props) {
  const player = game.players.find((p) => p.id === me);
  const current = game.players.find((p) => p.id === game.currentPlayerId)!;
  const mine = game.currentPlayerId === me;
  const seconds = useCountdown(auctionEndsAt);
  const [confirmBankrupt, setConfirmBankrupt] = useState(false);
  const [bid, setBid] = useState('');

  useEffect(() => {
    if (game.phase !== 'debt') setConfirmBankrupt(false);
  }, [game.phase]);

  const minBid = game.auction
    ? game.auction.highBidderId === null
      ? game.auction.startBid
      : game.auction.highBid + 1
    : 0;
  useEffect(() => {
    if (game.phase === 'auction') setBid(String(minBid));
  }, [game.phase, game.auction?.highBid, game.auction?.squareId]); // eslint-disable-line react-hooks/exhaustive-deps

  const btn = (label: string, action: ClientAction, primary = true) => {
    const c = check(game, me, action);
    return (
      <button
        key={label}
        type="button"
        className={primary ? '' : 'secondary'}
        disabled={!c.ok}
        title={c.ok ? undefined : c.reason}
        onClick={() => act(action)}
      >
        {label}
      </button>
    );
  };

  if (!player) return <div className="card"><p className="muted">İzleyicisin. Oyuncular oynuyor.</p></div>;
  if (player.bankrupt && game.phase !== 'finished') {
    return <div className="card"><p className="muted">İflas ettin. Oyunu izleyebilirsin.</p></div>;
  }

  switch (game.phase) {
    case 'finished': {
      return <WinnerCard game={game} me={me} />;
    }
    case 'start-roll': {
      const group = game.startGroups.find((g) => g.length > 1) ?? [];
      const waiting = group.includes(me) && game.startRolls[me] === undefined;
      return (
        <div className="card">
          <h2>Kim başlayacak?</h2>
          {waiting ? (
            <>
              <p className="muted">Herkes zar atıyor, en yüksek atan başlar.</p>
              {btn('Sıra zarını at', { type: 'start-roll' })}
            </>
          ) : group.includes(me) ? (
            <p className="muted">Zarın {game.startRolls[me]}. Diğerleri bekleniyor.</p>
          ) : (
            <p className="muted">Eşitlik olan oyuncular tekrar atıyor.</p>
          )}
        </div>
      );
    }
    case 'roll':
      return (
        <div className="card">
          {mine ? (
            <>
              <h2>Sıra sende</h2>
              {btn('Zar at', { type: 'roll' })}
              <p className="muted small">Ev yapmak için tahtadan arsanı seç.</p>
            </>
          ) : (
            <p className="muted">Sıra <b>{current.name}</b> oyuncusunda.</p>
          )}
        </div>
      );
    case 'decision': {
      const sq = BOARD[current.position]!;
      if (!mine) return <div className="card"><p className="muted"><b>{current.name}</b>, {sq.name} için karar veriyor.</p></div>;
      return (
        <div className="card">
          <h2>{sq.name}</h2>
          <p className="muted">
            Sahipsiz. Fiyat {isOwnable(sq) ? money(sq.price) : ''}.{' '}
            {game.settings.autoAuction ? 'Almazsan açık artırmaya çıkar.' : 'Almazsan sahipsiz kalır.'}
          </p>
          <div className="row">
            {btn('Satın al', { type: 'buy' })}
            {btn('Vazgeç', { type: 'decline' }, false)}
          </div>
        </div>
      );
    }
    case 'auction':
      // Açık artırma ayrı pencerede gösterilir (AuctionModal)
      return <div className="card"><p className="muted">Açık artırma sürüyor.</p></div>;
    case 'choose': {
      const c = game.pendingChoice;
      if (!c) return null;
      if (c.playerId !== me) {
        return <div className="card"><p className="muted"><b>{current.name}</b> kart için seçim yapıyor.</p></div>;
      }
      return (
        <div className="card">
          <h2>{c.kind === 'swap' ? 'Kiminle yer değiştireceksin?' : 'Bedava ev hangi arsaya?'}</h2>
          <div className="row wrap">
            {c.options.map((o) => {
              if (c.kind === 'swap') {
                const p = game.players.find((x) => x.id === o)!;
                return (
                  <button key={String(o)} type="button" className="secondary" onClick={() => act({ type: 'choose', targetId: String(o) })}>
                    {p.name} · {BOARD[p.position]!.name}
                  </button>
                );
              }
              const sq = BOARD[Number(o)]!;
              const h = game.properties[Number(o)]?.houses ?? 0;
              return (
                <button key={String(o)} type="button" className="secondary" onClick={() => act({ type: 'choose', squareId: Number(o) })}>
                  {sq.name} ({h === 4 ? 'otel olur' : `${h + 1}. ev`})
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    case 'jail': {
      if (!mine) return <div className="card"><p className="muted"><b>{current.name}</b> hapiste.</p></div>;
      return (
        <div className="card">
          <h2>Hapistesin ({current.jailTurns}/3)</h2>
          <p className="muted">Çift atarsan çıkarsın. Üç turda çift atamazsan {game.settings.jailFine} ödersin.</p>
          <div className="row wrap">
            {btn(`${game.settings.jailFine} öde`, { type: 'jail-pay' })}
            {current.jailCards > 0 && btn('Hapisten Çık kartı', { type: 'jail-card' })}
            {btn('Zar at', { type: 'jail-roll' }, false)}
          </div>
        </div>
      );
    }
    case 'debt': {
      const debt = game.debts.find((d) => d.debtorId === me) ?? game.debts[0]!;
      const debtor = game.players.find((p) => p.id === debt.debtorId)!;
      const to = debt.splitAmong?.length ? 'herkese' : debt.creditorId ? game.players.find((p) => p.id === debt.creditorId)?.name : 'bankaya';
      if (debt.debtorId !== me) {
        return (
          <div className="card">
            <p className="muted">
              <b>{debtor.name}</b> parası eksiye düştü (<span className="neg">{money(debtor.cash)}</span>), ev satıp ipotek ederek kapatmaya çalışıyor.
            </p>
          </div>
        );
      }
      const noAssets = nothingToSell(game, me);
      return (
        <div className="card debt-card">
          <h2>
            Paran eksiye düştü: <span className="neg">{money(player.cash)}</span>
          </h2>
          <p className="muted">
            {debt.reason}: {to} {money(debt.amount)} daha ödemen gerekiyor.{' '}
            {noAssets
              ? 'Satacak bir şeyin kalmadı, birazdan iflas edeceksin.'
              : 'Tahtadan ya da Mülklerim listesinden arsana tıklayıp ev sat veya ipotek et, ya da takasla para bul. Paran 0’ın üstüne çıkınca borç kendiliğinden ödenir.'}
          </p>
        </div>
      );
    }
    case 'end-turn':
      return (
        <div className="card">
          {mine ? (
            <>
              <h2>Turunu bitir</h2>
              {btn('Turu bitir', { type: 'end-turn' })}
              <p className="muted small">Bitirmeden önce ev yapabilir, ipotek edebilirsin.</p>
            </>
          ) : (
            <p className="muted">Sıra <b>{current.name}</b> oyuncusunda.</p>
          )}
        </div>
      );
    default:
      return null;
  }
}
