import type { GameState } from '@monopoly/shared';
import { useState } from 'react';
import { check, type ClientAction } from '../legal';

/** Borcun yokken oyundan çekilme (gönüllü iflas). İki adımlı uyarı ister. */
export function ResignButton({ game, me, act }: { game: GameState; me: string; act: (a: ClientAction) => void }) {
  const [confirm, setConfirm] = useState(false);
  const player = game.players.find((p) => p.id === me);
  if (!player || player.bankrupt || game.phase === 'finished') return null;
  const action: ClientAction = { type: 'declare-bankruptcy' };
  const c = check(game, me, action);

  if (!confirm) {
    return (
      <button type="button" className="danger-outline" disabled={!c.ok} title={c.ok ? undefined : c.reason} onClick={() => setConfirm(true)}>
        İflas et
      </button>
    );
  }
  return (
    <section className="panel confirm">
      <h2>Emin misin?</h2>
      <p className="muted">
        {game.debts.some((d) => d.debtorId === me)
          ? 'Her şeyin satılır, borcun ödenir. Geri alınamaz.'
          : 'Her şeyin bankaya gider. Geri alınamaz.'}
      </p>
      <div className="row">
        <button
          type="button"
          className="danger"
          onClick={() => {
            act(action);
            setConfirm(false);
          }}
        >
          İflas et
        </button>
        <button type="button" className="secondary" onClick={() => setConfirm(false)}>
          Vazgeç
        </button>
      </div>
    </section>
  );
}
