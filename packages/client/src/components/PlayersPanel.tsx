import type { GameState } from '@monopoly/shared';
import { money } from '../theme';

export function PlayersPanel({ game, me }: { game: GameState; me: string | null }) {
  return (
    <section className="card">
      <h2>Oyuncular</h2>
      <ul className="players">
        {game.players.map((p) => {
          const props = Object.values(game.properties).filter((x) => x.ownerId === p.id).length;
          return (
            <li key={p.id} className={[p.bankrupt ? 'out' : '', p.id === game.currentPlayerId ? 'turn' : ''].join(' ')}>
              <i className="dot" style={{ background: p.color }} />
              <span className="pname">
                {p.name}
                {p.id === me && ' (sen)'}
              </span>
              <span className="chips">
                {p.bankrupt && <em>iflas</em>}
                {p.inJail && !p.bankrupt && <em>hapiste</em>}
                {!p.connected && !p.bankrupt && <em>çevrimdışı</em>}
              </span>
              <span className="cash">{p.bankrupt ? '' : money(p.cash)}</span>
              <span className="muted small">{props > 0 ? `${props} arsa` : ''}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
