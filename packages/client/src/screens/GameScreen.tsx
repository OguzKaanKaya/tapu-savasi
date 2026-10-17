import { useEffect, useRef, useState } from 'react';
import { Pawn } from '../components/Pawn';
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
import { isMuted, setMuted, sfx } from '../sound';
import type { Connection } from '../useConnection';
import { useGameEffects } from '../useGameEffects';
import { useWide } from '../useWide';

export function GameScreen({ conn }: { conn: Connection }) {
  const { room, game, me } = conn;
  const [selected, setSelected] = useState<number | null>(null);
  const [muted, setMutedState] = useState(isMuted);
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [viewTrade, setViewTrade] = useState<number | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [summary, setSummary] = useState(false);
  const [bankruptShow, setBankruptShow] = useState<{ name: string; color: string; pawn?: string } | null>(null);
  const bankruptSeen = useRef<Set<string> | null>(null);
  const bankruptKey = game ? game.players.filter((p) => p.bankrupt).map((p) => p.id).join(',') : '';
  // Yeni iflas eden oyuncu için birkaç saniyelik iflas ekranı
  useEffect(() => {
    if (!game) return;
    const now = game.players.filter((p) => p.bankrupt);
    if (bankruptSeen.current === null) {
      bankruptSeen.current = new Set(now.map((p) => p.id));
      return;
    }
    const fresh = now.find((p) => !bankruptSeen.current!.has(p.id));
    for (const p of now) bankruptSeen.current.add(p.id);
    if (!fresh) return;
    setBankruptShow({ name: fresh.name, color: fresh.color, pawn: fresh.pawn });
    sfx.bankrupt();
    const t = window.setTimeout(() => setBankruptShow(null), 3400);
    return () => window.clearTimeout(t);
  }, [bankruptKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const finished = game?.phase === 'finished';
  useEffect(() => {
    if (!finished) return;
    // İflas ekranı bitsin, sonra özet açılsın
    const t = window.setTimeout(() => setSummary(true), 3600);
    return () => window.clearTimeout(t);
  }, [finished]);
  const wide = useWide();
  useGameEffects(game, me);
  if (!room || !game) return null;
  const inGame = !!me && game.players.some((p) => p.id === me);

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
      <div className="share-row2">
        <button
          type="button"
          className={`share-invite${copied ? ' done' : ''}`}
          onClick={() => {
            void copyInvite(room.code);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? 'Kopyalandı ✓' : 'Davet linkini kopyala'}
        </button>
        <button
          type="button"
          className="code-pill"
          title="Oda kodunu kopyala"
          onClick={() => {
            void navigator.clipboard?.writeText(room.code).catch(() => undefined);
            setCodeCopied(true);
            window.setTimeout(() => setCodeCopied(false), 1500);
          }}
        >
          {codeCopied ? '✓' : room.code}
        </button>
      </div>
      {!inGame && <p className="muted small center-text">İzleyicisin</p>}
    </section>
  );

  const overlays = (
    <>
      {selected !== null && (
        <SquareDetail game={game} me={inGame ? me : null} squareId={selected} act={conn.act} onClose={() => setSelected(null)} />
      )}
      {bankruptShow && (
        <div className="bankrupt-overlay" role="alert">
          <div className="bankrupt-card" style={{ ['--pc' as string]: bankruptShow.color }}>
            <span className="bk-pawn">
              <Pawn pawn={bankruptShow.pawn} color={bankruptShow.color} size={64} />
            </span>
            <h2>{bankruptShow.name} iflas etti!</h2>
            <p>Elendi.</p>
          </div>
        </div>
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
      <PlayersPanel
        game={game}
        me={me}
        hostId={room.hostId}
        turnSkipEndsAt={conn.turnSkipEndsAt}
        onKick={conn.kick}
        focusId={focusId}
        onFocus={setFocusId}
      />
      {me && inGame && <TradePanel game={game} me={me} act={conn.act} />}
      {me && inGame && <MyProperties game={game} me={me} onSelect={setSelected} />}
      {/* İflas et: panelin en altında, diğer butonlardan uzakta */}
      {me && inGame && (
        <div className="resign-row">
          <ResignButton game={game} me={me} act={conn.act} />
        </div>
      )}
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
            focusId={focusId}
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
      <Board game={game} me={me} selected={selected} onSelect={setSelected} onOpenTrade={setViewTrade} turnEndsAt={conn.turnSkipEndsAt} focusId={focusId} />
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
