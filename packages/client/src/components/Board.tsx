import { BOARD, type GameState, type Square } from '@monopoly/shared';
import { GROUP_COLORS, money } from '../theme';

/** Kare numarasından ızgara konumu (satır, sütun; 1 tabanlı). 0 sağ altta, saat yönünde ilerler. */
function gridPos(i: number): { row: number; col: number } {
  if (i <= 10) return { row: 11, col: 11 - i };
  if (i <= 19) return { row: 11 - (i - 10), col: 1 };
  if (i <= 30) return { row: 1, col: 1 + (i - 20) };
  return { row: 1 + (i - 30), col: 11 };
}

function label(sq: Square): { name: string; sub: string; short: string } {
  switch (sq.kind) {
    case 'go':
      return { name: 'BAŞLANGIÇ', sub: '', short: '' };
    case 'jail':
      return { name: 'HAPİS', sub: 'ziyaret', short: '' };
    case 'parking':
      return { name: 'OTOPARK', sub: '', short: '' };
    case 'gotojail':
      return { name: 'HAPSE GİT', sub: '', short: '' };
    case 'chance':
      return { name: 'ŞANS', sub: '', short: '?' };
    case 'chest':
      return { name: 'KASA', sub: '', short: 'K' };
    case 'tax':
      return { name: sq.name, sub: money(sq.amount), short: 'VRG' };
    case 'station':
      return { name: sq.name, sub: money(sq.price), short: 'İST' };
    case 'utility':
      return { name: sq.name, sub: money(sq.price), short: 'ŞRK' };
    default:
      return { name: sq.name, sub: money(sq.price), short: '' };
  }
}

interface Props {
  game: GameState;
  me: string | null;
  selected: number | null;
  onSelect: (id: number) => void;
}

export function Board({ game, me, selected, onSelect }: Props) {
  const playersBySquare = new Map<number, typeof game.players>();
  for (const p of game.players) {
    if (p.bankrupt) continue;
    playersBySquare.set(p.position, [...(playersBySquare.get(p.position) ?? []), p]);
  }
  const ownerColor = (id: string | null) => game.players.find((p) => p.id === id)?.color;

  return (
    <div className="board" role="grid" aria-label="Monopoly tahtası">
      {BOARD.map((sq) => {
        const { row, col } = gridPos(sq.id);
        const prop = game.properties[sq.id];
        const here = playersBySquare.get(sq.id) ?? [];
        const text = label(sq);
        const corner = [0, 10, 20, 30].includes(sq.id);
        const owner = prop?.ownerId ? ownerColor(prop.ownerId) : undefined;
        const side = sq.id < 10 ? 'bottom' : sq.id < 20 ? 'left' : sq.id < 30 ? 'top' : 'right';
        return (
          <button
            key={sq.id}
            type="button"
            className={[
              'sq',
              `sq-${sq.kind}`,
              corner ? 'corner' : `side-${side}`,
              selected === sq.id ? 'selected' : '',
              prop?.mortgaged ? 'mortgaged' : '',
            ].join(' ')}
            style={{ gridRow: row, gridColumn: col }}
            onClick={() => onSelect(sq.id)}
            aria-label={`${sq.name}${prop?.ownerId ? ', sahibi var' : ''}`}
          >
            <span className="face">
            {sq.kind === 'property' && (
              <span className="band" style={{ background: GROUP_COLORS[sq.group] }}>
                {prop && prop.houses > 0 && prop.houses < 5 &&
                  Array.from({ length: prop.houses }, (_, i) => <i key={i} className="house" />)}
                {prop && prop.houses === 5 && <i className="hotel" />}
              </span>
            )}
            {text.short && <span className="sq-short">{text.short}</span>}
            <span className="sq-name">{text.name}</span>
            {text.sub && <span className="sq-sub">{text.sub}</span>}
            {prop?.mortgaged && <span className="mort">İP</span>}
            {owner && <span className="owner" style={{ background: owner }} />}
            {here.length > 0 && (
              <span className="tokens">
                {here.map((p) => (
                  <i
                    key={p.id}
                    className={['token', p.id === game.currentPlayerId ? 'active' : '', p.id === me ? 'me' : ''].join(' ')}
                    style={{ background: p.color }}
                    title={p.name}
                  />
                ))}
              </span>
            )}
            </span>
          </button>
        );
      })}
      <div className="center">
        <div className="deck deck-chance"><span>?</span>ŞANS</div>
        <div className="deck deck-chest"><span>K</span>KASA</div>
        <Dice game={game} />
      </div>
    </div>
  );
}

function Dice({ game }: { game: GameState }) {
  const current = game.players.find((p) => p.id === game.currentPlayerId);
  const recent = game.log.slice(-4);
  return (
    <div className="center-inner">
      <div className="center-title">MONOPOLY</div>
      {game.dice && (
        <div className="dice" aria-label={`Zar: ${game.dice[0]} ve ${game.dice[1]}`}>
          <span>{game.dice[0]}</span>
          <span>{game.dice[1]}</span>
        </div>
      )}
      {current && game.phase !== 'finished' && game.phase !== 'start-roll' && (
        <div className="turn-info">
          Sıra <b style={{ color: current.color }}>{current.name}</b>
        </div>
      )}
      {game.lastCard && (
        <div className={`drawn drawn-${game.lastCard.deck}`}>
          <b>{game.lastCard.deck === 'chance' ? 'ŞANS' : 'KASA'}</b>
          <span>{game.lastCard.text}</span>
        </div>
      )}
      <ul className="mini-log">
        {recent.map((l, i) => (
          <li key={`${game.version}-${i}`}>{l}</li>
        ))}
      </ul>
    </div>
  );
}
