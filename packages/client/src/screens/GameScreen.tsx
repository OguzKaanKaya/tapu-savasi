import { useEffect, useState } from 'react';
import { GameSummary } from '../components/GameSummary';
import { ActionBar } from '../components/ActionBar';
import { AuctionModal } from '../components/AuctionModal';
import { Board } from '../components/Board';
import { LeaveButton } from '../components/LeaveButton';
import { MyProperties } from '../components/MyProperties';
import { PlayersPanel } from '../components/PlayersPanel';
import { ResignButton } from '../components/ResignButton';
import { SideTabs } from '../components/SideTabs';
import { SquareDetail } from '../components/SquareDetail';
import { TradePanel, TradeView } from '../components/TradePanel';
import { copyInvite } from '../invite';
import { isMuted, setMuted } from '../sound';
import { money } from '../theme';
import type { Connection } from '../useConnection';
import { useGameEffects } from '../useGameEffects';
import { useWide } from '../useWide';

export function GameScreen({ conn }: { conn: Connection }) {
  const { room, game, me } = conn;
  const [selected, setSelected] = useState<number | null>(null);
  const [muted, setMutedState] = useState(isMuted);
  const [copied, setCopied] = useState(false);
  const [viewTrade, setViewTrade] = useState<number | null>(null);
  const [summary, setSummary] = useState(false);
  const finished = game?.phase === 'finished';
  useEffect(() => {
    if (finished) setSummary(true);
  }, [finished]);
  const wide = useWide();
  useGameEffects(game, me);
  if (!room || !game) return null;
  const inGame = !!me && game.players.some((p) => p.id === me);
  const link = `${location.origin}/?oda=${room.code}`;

  const action = me ? <ActionBar game={game} me={me} auctionEndsAt={conn.auctionEndsAt} act={conn.act} /> : null;
  const newGame =
    game.phase === 'finished' ? (
      <div className="row wrap">
        <button type="button" className="secondary" onClick={() => setSummary(true)}>
          Oyun özeti
        </button>
        {room.hostId === me && (
          <button type="button" onClick={conn.resetRoom}>
            Yeni oyun (herkes lobiye döner)
          </button>
        )}
      </div>
    ) : null;

  const share = (
    <section className="panel">
      <div className="panel-head">
        <LeaveButton inProgress={game.phase !== 'finished' && inGame} onLeave={conn.leave} />
        <button
          type="button"
          className="icon-btn"
          aria-pressed={!muted}
          title={muted ? 'Sesi aç' : 'Sesi kapat'}
          onClick={() => {
            setMuted(!muted);
            setMutedState(!muted);
          }}
        >
          {muted ? 'Ses kapalı' : 'Ses açık'}
        </button>
      </div>
      <h2 className="panel-title">Oyunu paylaş</h2>
      <div className="share-row">
        <input readOnly value={link} aria-label="Davet linki" onFocus={(e) => e.currentTarget.select()} />
        <button
          type="button"
          className="secondary"
          onClick={() => {
            void copyInvite(room.code);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? 'Kopyalandı' : 'Kopyala'}
        </button>
      </div>
      <p className="muted small settings-line">
        Oda <b>{room.code}</b> · Başlangıç {money(game.settings.startingCash)} · Maaş {money(game.settings.passGoBonus)} · Açık
        artırma {game.settings.autoAuction ? 'açık' : 'kapalı'}
        {!inGame && ' · İzleyicisin'}
      </p>
    </section>
  );

  const overlays = (
    <>
      {selected !== null && (
        <SquareDetail game={game} me={inGame ? me : null} squareId={selected} act={conn.act} onClose={() => setSelected(null)} />
      )}
      {summary && finished && <GameSummary game={game} scores={room.scores ?? []} onClose={() => setSummary(false)} />}
      {viewTrade !== null && <TradeView game={game} id={viewTrade} onClose={() => setViewTrade(null)} />}
      {game.phase === 'auction' && game.auction && (
        <AuctionModal game={game} me={inGame ? me : null} auctionEndsAt={conn.auctionEndsAt} act={conn.act} />
      )}
    </>
  );

  const right = (
    <>
      <PlayersPanel game={game} me={me} hostId={room.hostId} turnSkipEndsAt={conn.turnSkipEndsAt} onKick={conn.kick} />
      {me && inGame && (
        <div className="resign-row">
          <ResignButton game={game} me={me} act={conn.act} />
        </div>
      )}
      {me && inGame && <TradePanel game={game} me={me} act={conn.act} />}
      {me && inGame && <MyProperties game={game} me={me} onSelect={setSelected} />}
    </>
  );

  if (wide) {
    return (
      <main className="gamepage">
        <aside className="col-left">
          {share}
          <SideTabs game={game} chat={room.chat} onSend={conn.sendChat} onOpenTrade={setViewTrade} />
        </aside>
        <div className="col-board">
          <Board
            game={game}
            me={me}
            selected={selected}
            onSelect={setSelected}
            onOpenTrade={setViewTrade}
            turnEndsAt={conn.turnSkipEndsAt}
            stage={
              <>
                {action}
                {newGame}
              </>
            }
          />
        </div>
        <aside className="col-right">{right}</aside>
        {overlays}
      </main>
    );
  }

  return (
    <main className="gamepage narrow">
      <Board game={game} me={me} selected={selected} onSelect={setSelected} onOpenTrade={setViewTrade} turnEndsAt={conn.turnSkipEndsAt} />
      <div className="stage-narrow">
        {action}
        {newGame}
      </div>
      {right}
      <SideTabs game={game} chat={room.chat} onSend={conn.sendChat} onOpenTrade={setViewTrade} />
      {share}
      {overlays}
    </main>
  );
}
