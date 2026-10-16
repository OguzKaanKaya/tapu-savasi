import { BOARD, type GameState } from '@monopoly/shared';
import { useEffect, useState } from 'react';
import { check, type ClientAction } from '../legal';
import { money } from '../theme';
import { Pawn } from './Pawn';
import { ModalBackdrop } from './Modal';
import { PropertyCard } from './PropertyCard';

interface Props {
  game: GameState;
  me: string | null;
  auctionEndsAt: number | null;
  act: (a: ClientAction) => void;
}

/** Açık artırma penceresi: güncel teklif, geri sayım çubuğu, hızlı teklif butonları ve teklif geçmişi. */
export function AuctionModal({ game, me, auctionEndsAt, act }: Props) {
  const auc = game.auction!;
  const sq = BOARD[auc.squareId]!;
  const [now, setNow] = useState(Date.now());
  const [custom, setCustom] = useState('');
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(t);
  }, []);

  const total = game.settings.auctionSeconds * 1000;
  const left = auctionEndsAt ? Math.max(0, auctionEndsAt - now) : total;
  const pct = Math.max(0, Math.min(100, (left / total) * 100));
  const leader = game.players.find((p) => p.id === auc.highBidderId);
  const seller = game.players.find((p) => p.id === auc.sellerId);
  const player = game.players.find((p) => p.id === me);
  const base = leader ? auc.highBid : auc.startBid;
  const quick = leader ? [2, 10, 100].map((d) => ({ amount: base + d, label: `+${d}` })) : [0, 10, 100].map((d) => ({ amount: base + d, label: d ? `+${d}` : 'açılış' }));
  const canBid = !!player && !player.bankrupt && auc.sellerId !== me;
  const name = (id: string) => game.players.find((p) => p.id === id);
  const bids = [...(auc.bids ?? [])].reverse();

  const bidBtn = (amount: number, label: string) => {
    const a: ClientAction = { type: 'bid', amount };
    const c = me ? check(game, me, a) : { ok: false, reason: '' };
    return (
      <button key={label} type="button" className="bid-btn" disabled={!c.ok} title={c.ok ? undefined : c.reason} onClick={() => act(a)}>
        <b>{money(amount)}</b>
        <small>{label}</small>
      </button>
    );
  };

  return (
    <ModalBackdrop className="auction-backdrop">
      <section className="auction" role="dialog" aria-label="Açık artırma">
        <p className="auction-kicker">Açık artırma{seller ? ` · satıcı ${seller.name}` : ''}</p>
        <h2 className="auction-title">{sq.name}</h2>
        <div className="auction-body">
          <div className="auction-left">
            <small className="muted">Güncel teklif</small>
            <div className="auction-current">
              {leader ? (
                <>
                  <i className="pawn-badge big" style={{ ['--pc' as string]: leader.color }}>
                    <Pawn pawn={leader.pawn} color={leader.color} size={34} />
                  </i>
                  <span className="amount">{money(auc.highBid)}</span>
                </>
              ) : (
                <span className="amount muted">Açılış {money(auc.startBid)}</span>
              )}
            </div>
            <div className="auction-timer">
              <small className={left < 3000 ? 'urgent' : 'muted'}>{Math.ceil(left / 1000)} sn içinde satılır</small>
              <div className="bar-track">
                <div className={`bar-fill${left < 3000 ? ' hot' : ''}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
            {canBid ? (
              <>
                <small className="muted">Paran {money(player!.cash)}</small>
                <div className="bid-grid">{quick.map((q) => bidBtn(q.amount, q.label))}</div>
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Math.round(Number(custom));
                    if (Number.isFinite(n) && n > 0) act({ type: 'bid', amount: n });
                    setCustom('');
                  }}
                >
                  <input type="number" inputMode="numeric" placeholder="Başka bir miktar" value={custom} onChange={(e) => setCustom(e.target.value)} />
                  <button type="submit" className="secondary">
                    Teklif
                  </button>
                </form>
              </>
            ) : (
              <p className="muted small">{auc.sellerId === me ? 'Senin arsan.' : 'İzliyorsun.'}</p>
            )}
            <ul className="bid-history">
              {bids.length === 0 && <li className="muted">Henüz teklif yok</li>}
              {bids.map((b, i) => {
                const p = name(b.playerId);
                return (
                  <li key={`${b.amount}-${i}`} style={{ opacity: Math.max(0.25, 1 - i * 0.12) }}>
                    <i className="dot" style={{ background: p?.color }} /> <b>{p?.name}</b> {money(b.amount)} teklif etti
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="auction-right">
            <PropertyCard game={game} squareId={auc.squareId} me={me} />
          </div>
        </div>
      </section>
    </ModalBackdrop>
  );
}
