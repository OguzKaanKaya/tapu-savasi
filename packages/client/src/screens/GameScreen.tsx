import { useState } from 'react';
import { isMuted, setMuted } from '../sound';
import { useGameEffects } from '../useGameEffects';
import { ActionBar } from '../components/ActionBar';
import { Board } from '../components/Board';
import { Chat } from '../components/Chat';
import { copyInvite } from '../invite';
import { LeaveButton } from '../components/LeaveButton';
import { Log } from '../components/Log';
import { PlayersPanel } from '../components/PlayersPanel';
import { TradePanel } from '../components/TradePanel';
import { ResignButton } from '../components/ResignButton';
import { SquareDetail } from '../components/SquareDetail';
import type { Connection } from '../useConnection';

export function GameScreen({ conn }: { conn: Connection }) {
  const { room, game, me } = conn;
  const [selected, setSelected] = useState<number | null>(null);
  const [muted, setMutedState] = useState(isMuted);
  useGameEffects(game, me);
  if (!room || !game) return null;
  const inGame = !!me && game.players.some((p) => p.id === me);

  return (
    <main className="screen wide">
      <header className="bar">
        <LeaveButton inProgress={game.phase !== 'finished' && inGame} onLeave={conn.leave} />
        <h1>Oda {room.code}</h1>
        {!inGame && <span className="muted">İzleyici olarak izliyorsun</span>}
        <button type="button" className="secondary" onClick={() => void copyInvite(room.code)}>
          Davet linki
        </button>
        <button
          type="button"
          className="secondary sound-toggle"
          aria-pressed={!muted}
          onClick={() => {
            setMuted(!muted);
            setMutedState(!muted);
          }}
        >
          {muted ? 'Ses kapalı' : 'Ses açık'}
        </button>
      </header>
      <div className="game">
        <div className="col-main">
          <Board game={game} me={me} selected={selected} onSelect={setSelected} />
          {me && <ActionBar game={game} me={me} auctionEndsAt={conn.auctionEndsAt} act={conn.act} />}
          {me && inGame && <TradePanel game={game} me={me} act={conn.act} />}
          {me && inGame && <ResignButton game={game} me={me} act={conn.act} />}
          {game.phase === 'finished' && room.hostId === me && (
            <button type="button" onClick={() => conn.startGame(game.settings)}>
              Yeni oyun başlat
            </button>
          )}
        </div>
        <div className="col-side">
          <SquareDetail game={game} me={inGame ? me : null} squareId={selected} act={conn.act} />
          <PlayersPanel game={game} me={me} hostId={room.hostId} turnSkipEndsAt={conn.turnSkipEndsAt} onKick={conn.kick} />
          <Log game={game} />
          <Chat messages={room.chat} onSend={conn.sendChat} height={160} />
        </div>
      </div>
    </main>
  );
}
