import { BOARD, mortgageValue, isOwnable, type GameState } from '@monopoly/shared';
import { useState } from 'react';
import { check, type ClientAction } from '../legal';
import { GROUP_COLORS, money } from '../theme';

interface Props {
  game: GameState;
  me: string | null;
  squareId: number | null;
  act: (a: ClientAction) => void;
  onClose?: () => void;
}

export function SquareDetail({ game, me, squareId, act, onClose }: Props) {
  const [startBid, setStartBid] = useState('');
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
    <section className="panel">
      <div className="panel-head">
        <h2 className="panel-title left">
          {sq.kind === 'property' && <i className="dot" style={{ background: GROUP_COLORS[sq.group] }} />} {sq.name}
        </h2>
        {onClose && (
          <button type="button" className="icon-btn" aria-label="Kapat" onClick={onClose}>
            ×
          </button>
        )}
      </div>

      {sq.kind === 'property' && (
        <table className="rents">
          <tbody>
            <tr><td>Kira</td><td>{money(sq.rents[0])}</td></tr>
            <tr><td>Renk grubu tamamsa</td><td>{money(sq.rents[0] * 2)}</td></tr>
            {[1, 2, 3, 4].map((n) => (
              <tr key={n}><td>{n} ev</td><td>{money(sq.rents[n]!)}</td></tr>
            ))}
            <tr><td>Otel</td><td>{money(sq.rents[5])}</td></tr>
            <tr><td>Ev fiyatı</td><td>{money(sq.houseCost)}</td></tr>
          </tbody>
        </table>
      )}
      {sq.kind === 'station' && <p className="muted">Sahip olunan istasyon sayısına göre kira: 25, 50, 100, 200.</p>}
      {sq.kind === 'utility' && <p className="muted">Zar toplamının 4 katı; iki şirket de aynı oyuncudaysa 10 katı.</p>}
      {sq.kind === 'tax' && <p className="muted">Bankaya {money(sq.amount)} ödenir.</p>}
      {sq.kind === 'chance' && <p className="muted">Gelen oyuncu Şans destesinden kart çeker.</p>}
      {sq.kind === 'chest' && <p className="muted">Gelen oyuncu Kasa destesinden kart çeker.</p>}
      {sq.kind === 'gotojail' && <p className="muted">Gelen oyuncu doğrudan hapse gider.</p>}
      {sq.kind === 'parking' && <p className="muted">Bir şey olmaz.</p>}
      {sq.kind === 'go' && <p className="muted">Geçerken ya da üstüne gelince {game.settings.passGoBonus} alırsın.</p>}
      {sq.kind === 'jail' && <p className="muted">Ziyaret edenlere bir şey olmaz.</p>}

      {isOwnable(sq) && (
        <>
          <p>
            Fiyat <b>{money(sq.price)}</b> · İpotek değeri <b>{money(mortgageValue(sq))}</b>
          </p>
          <p>
            {owner ? (
              <>
                Sahibi <b style={{ color: owner.color }}>{owner.name}</b>
                {prop?.mortgaged && ' (ipotekli)'}
                {sq.kind === 'property' && prop && prop.houses > 0 && ` · ${prop.houses === 5 ? 'otel' : `${prop.houses} ev`}`}
              </>
            ) : (
              'Sahipsiz'
            )}
          </p>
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
  );
}
