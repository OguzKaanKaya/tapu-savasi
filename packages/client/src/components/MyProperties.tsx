import { BOARD, type GameState } from '@monopoly/shared';
import { GROUP_COLORS, money } from '../theme';

/** Oyuncunun mülkleri; tıklayınca arsa detayı açılır. */
export function MyProperties({ game, me, onSelect }: { game: GameState; me: string; onSelect: (id: number) => void }) {
  const mine = Object.values(game.properties)
    .filter((p) => p.ownerId === me)
    .sort((a, b) => a.squareId - b.squareId);
  if (mine.length === 0) {
    // Boşken tek satırlık sönük kart
    return <section className="panel panel-empty">Henüz mülkün yok</section>;
  }
  return (
    <section className="panel">
      <h2 className="panel-title left">Mülklerim ({mine.length})</h2>
      {(
        <ul className="props">
          {mine.map((p) => {
            const sq = BOARD[p.squareId]!;
            const color = sq.kind === 'property' ? GROUP_COLORS[sq.group] : sq.kind === 'station' ? '#9aa3b5' : '#5fc3d9';
            return (
              <li key={p.squareId}>
                <button type="button" className={`prop-row${p.mortgaged ? ' mortgaged' : ''}`} style={{ ['--gc' as string]: color }} onClick={() => onSelect(p.squareId)}>
                  <span className="pname">{sq.name}</span>
                  {p.houses > 0 && <span className="tag">{p.houses === 5 ? 'otel' : `${p.houses} ev`}</span>}
                  {p.mortgaged && <span className="tag warn">ipotekli</span>}
                  {'price' in sq && <span className="muted small">{money(sq.price)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
