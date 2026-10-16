import type { GameState } from '@monopoly/shared';
import { useEffect, useState } from 'react';
import { KickButton } from './KickButton';
import { AnimatedCash } from './AnimatedCash';
import { Pawn } from './Pawn';

interface Props {
  game: GameState;
  me: string | null;
  /** Oda sahibinin kimliği */
  hostId: string | null;
  turnSkipEndsAt: number | null;
  onKick: (playerId: string) => void;
  /** Tahtada mülkleri vurgulanan oyuncu */
  focusId?: string | null;
  onFocus?: (playerId: string | null) => void;
}

function useSeconds(endsAt: number | null): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [endsAt]);
  return endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0;
}

export function PlayersPanel({ game, me, hostId, turnSkipEndsAt, onKick, focusId, onFocus }: Props) {
  const seconds = useSeconds(turnSkipEndsAt);
  const isHost = !!me && me === hostId;
  const current = game.players.find((p) => p.id === game.currentPlayerId);
  return (
    <section className="panel">
      <h2 className="panel-title">Oyuncular</h2>
      {turnSkipEndsAt && current && !current.connected && game.phase !== 'start-roll' && (
        <p className="muted small">
          <b>{current.name}</b> koptu · {seconds} sn
        </p>
      )}
      <ul className="players">
        {game.players.map((p) => {
          const props = Object.values(game.properties).filter((x) => x.ownerId === p.id).length;
          return (
            <li
              key={p.id}
              className={[p.bankrupt ? 'out' : '', p.id === game.currentPlayerId ? 'turn' : '', onFocus ? 'focusable' : '', focusId === p.id ? 'focused' : ''].join(' ')}
              onClick={(e) => {
                // içteki butonlar (at vb.) seçimi değiştirmesin
                if (!onFocus || (e.target as HTMLElement).closest('button')) return;
                onFocus(focusId === p.id ? null : p.id);
              }}
            >
              <i className="pawn-badge" style={{ ['--pc' as string]: p.color }}>
                <Pawn pawn={p.pawn} color={p.color} size={20} />
              </i>
              <span className="pname">
                {p.name}
                {p.id === me && ' (sen)'}
                {p.id === hostId && <span className="crown" title="Oda sahibi"> ♛</span>}
              </span>
              <span className="chips">
                {p.bankrupt && <em>iflas</em>}
                {p.inJail && !p.bankrupt && <em>hapiste</em>}
                {!p.connected && !p.bankrupt && <em>çevrimdışı</em>}
              </span>
              <span className="cash-cell">{p.bankrupt ? '' : <AnimatedCash value={p.cash} />}</span>
              <span className="muted small">{props > 0 ? `${props} arsa` : ''}</span>
              {isHost && p.id !== me && !p.bankrupt && game.phase !== 'finished' && (
                <KickButton name={p.name} inGame onKick={() => onKick(p.id)} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
