import { BOARD, mortgageValue, isOwnable, type GameState } from '@monopoly/shared';
import { useEffect } from 'react';
import { useState } from 'react';
import { check, type ClientAction } from '../legal';
import { money } from '../theme';
import { PropertyCard } from './PropertyCard';

interface Props {
  game: GameState;
  me: string | null;
  squareId: number | null;
  act: (a: ClientAction) => void;
  onClose?: () => void;
}

export function SquareDetail({ game, me, squareId, act, onClose }: Props) {
  const [startBid, setStartBid] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (squareId === null) {
    return (
      <section className="panel">
        <h2 className="panel-title">Arsa</h2>
        <p className="muted">Tahtadan bir kareye dokun: fiyat, kira ve sahibi burada görünür. Kendi arsanda ev ve ipotek işlemleri de burada.</p>
      </section>
    );
  }
  const sq = BOARD[squareId]!;
  const prop = game.properties[squareId];
  const owner = game.players.find((p) => p.id === prop?.ownerId);
  const mineSq = !!me && prop?.ownerId === me;

  const action = (label: string, a: ClientAction, danger = false) => {
    if (!me) return null;
    const c = check(game, me, a);
    return (
      <button
        key={label}
        type="button"
        className={danger ? 'secondary' : ''}
        disabled={!c.ok}
        title={c.ok ? undefined : c.reason}
        onClick={() => act(a)}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <section className="pcard-modal" role="dialog" aria-label={sq.name}>
        {onClose && (
          <button type="button" className="icon-btn pcard-close" aria-label="Kapat" onClick={onClose}>
            ×
          </button>
        )}
        <PropertyCard game={game} squareId={squareId} me={me} />
      {isOwnable(sq) && (
        <>
          {prop && prop.houses > 0 && sq.kind === 'property' && (
            <p className="muted small center-text">Üzerinde {prop.houses === 5 ? 'otel' : `${prop.houses} ev`} var.</p>
          )}
          {mineSq && (
            <div className="row wrap">
              {sq.kind === 'property' && action(`Ev yap (${money(sq.houseCost)})`, { type: 'build-house', squareId: sq.id })}
              {sq.kind === 'property' && action(`Ev sat (+${money(Math.floor(sq.houseCost / 2))})`, { type: 'sell-house', squareId: sq.id }, true)}
              {prop?.mortgaged
                ? action('İpoteği kaldır', { type: 'unmortgage', squareId: sq.id })
                : action(`İpotek et (+${money(mortgageValue(sq))})`, { type: 'mortgage', squareId: sq.id }, true)}
            </div>
          )}
          {mineSq && (
            <div className="row">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={startBid}
                placeholder={`Açılış fiyatı (${money(Math.floor(sq.price / 2))})`}
                onChange={(e) => setStartBid(e.target.value)}
                aria-label="Açık artırma açılış fiyatı"
              />
              {action(
                'Açık artırmaya çıkar',
                { type: 'auction-start', squareId: sq.id, startBid: startBid.trim() === '' ? undefined : Math.round(Number(startBid)) || 0 },
                true,
              )}
            </div>
          )}
        </>
      )}
      </section>
    </div>
  );
}
