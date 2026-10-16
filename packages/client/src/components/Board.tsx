import { BOARD, type GameState, type Player, type Square } from '@monopoly/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GROUP_COLORS, money } from '../theme';
import { Buildings } from './Buildings';
import { Pawn } from './Pawn';
import { LogLine } from './LogLine';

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
  /** Tahtanın ortasında gösterilecek hamle paneli (geniş ekranda). */
  stage?: ReactNode;
  /** Günlükteki takasa tıklanınca */
  onOpenTrade?: (id: number) => void;
  /** Sıra süresinin bittiği an (sunucudan) */
  turnEndsAt?: number | null;
}

const STEP_MS = 140;

/**
 * Piyonları kare kare yürütür: ileriye 12 kareye kadar hareket adım adım gösterilir,
 * hapse gitme ve uzak sıçramalar doğrudan yapılır.
 */
function useAnimatedPositions(players: Player[]): Record<string, number> {
  const [pos, setPos] = useState<Record<string, number>>(() => Object.fromEntries(players.map((p) => [p.id, p.position])));
  const targets = useRef<Record<string, number>>({});

  useEffect(() => {
    setPos((prev) => {
      const next = { ...prev };
      for (const p of players) {
        const cur = prev[p.id];
        if (cur === undefined || cur === p.position) {
          next[p.id] = p.position;
          delete targets.current[p.id];
          continue;
        }
        const dist = (p.position - cur + 40) % 40;
        const walk = dist > 0 && dist <= 12 && !(p.inJail && p.position === 10);
        if (walk) targets.current[p.id] = p.position;
        else {
          next[p.id] = p.position;
          delete targets.current[p.id];
        }
      }
      return next;
    });
  }, [players]);

  useEffect(() => {
    const t = window.setInterval(() => {
      if (Object.keys(targets.current).length === 0) return;
      setPos((prev) => {
        const next = { ...prev };
        for (const [id, to] of Object.entries(targets.current)) {
          if (next[id] === to) {
            delete targets.current[id];
            continue;
          }
          next[id] = ((next[id] ?? to) + 1) % 40;
        }
        return next;
      });
    }, STEP_MS);
    return () => window.clearInterval(t);
  }, []);

  return pos;
}

export function Board({ game, me, selected, onSelect, stage, onOpenTrade, turnEndsAt }: Props) {
  const shown = useAnimatedPositions(game.players);
  const playersBySquare = new Map<number, typeof game.players>();
  for (const p of game.players) {
    if (p.bankrupt) continue;
    const at = shown[p.id] ?? p.position;
    playersBySquare.set(at, [...(playersBySquare.get(at) ?? []), p]);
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
        const ownerP = prop?.ownerId ? game.players.find((p) => p.id === prop.ownerId) : undefined;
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
              owner ? 'owned' : '',
            ].join(' ')}
            style={{ gridRow: row, gridColumn: col, ...(owner ? { ['--own' as string]: owner } : {}) }}
            onClick={() => onSelect(sq.id)}
            aria-label={`${sq.name}${ownerP ? `, sahibi ${ownerP.name}` : ''}`}
          >
            <span className="face">
            {sq.kind === 'property' && (
              <span className="band" style={{ background: GROUP_COLORS[sq.group] }}>
                {prop && <Buildings houses={prop.houses} />}
              </span>
            )}
            {text.short && <span className="sq-short">{text.short}</span>}
            <span className={`sq-name${Math.max(...text.name.split(' ').map((w) => w.length)) > 7 ? ' long' : ''}`}>{text.name}</span>
            {text.sub && <span className="sq-sub">{text.sub}</span>}
            {prop?.mortgaged && <span className="mort">İP</span>}
            {owner && <span className="owner" style={{ background: owner }} />}
            {here.length > 0 && (
              <span className="tokens">
                {here.map((p) => (
                  <span key={p.id} className={`token-wrap${p.id === game.currentPlayerId ? ' active' : ''}`}>
                    <Pawn pawn={p.pawn} color={p.color} title={p.name} />
                  </span>
                ))}
              </span>
            )}
            </span>
          </button>
        );
      })}
      <div className="center">
        <Dice game={game} stage={stage} onOpenTrade={onOpenTrade} turnEndsAt={turnEndsAt ?? null} />
      </div>
    </div>
  );
}

function Dice({
  game,
  stage,
  onOpenTrade,
  turnEndsAt,
}: {
  game: GameState;
  stage?: ReactNode;
  onOpenTrade?: (id: number) => void;
  turnEndsAt: number | null;
}) {
  // Tur geçince motor zarı temizler; son atılan zar ortada görünmeye devam etsin
  const lastDice = useRef<[number, number] | null>(game.dice);
  if (game.dice) lastDice.current = game.dice;
  const dice = game.dice ?? lastDice.current;
  const current = game.players.find((p) => p.id === game.currentPlayerId);
  const recent = game.log.slice(-6).reverse();
  return (
    <div className="center-inner">
      <div className="center-title">MONOPOLY</div>
      {dice && <RollingDice dice={dice} seq={game.rollSeq ?? 0} />}
      {current && game.phase !== 'finished' && game.phase !== 'start-roll' && (
        <div className="turn-info">
          Sıra <b style={{ color: current.color }}>{current.name}</b>
        {turnEndsAt && <TurnClock endsAt={turnEndsAt} />}
        </div>
      )}
      {game.lastCard && (
        <div className={`drawn drawn-${game.lastCard.deck}`}>
          <b>{game.lastCard.deck === 'chance' ? 'ŞANS' : 'KASA'}</b>
          <span>{game.lastCard.text}</span>
        </div>
      )}
      {stage && <div className="stage">{stage}</div>}
      <ul className="mini-log">
        {recent.map((l, i) => (
          <li key={`${game.version}-${i}`}>
            <LogLine text={l} onOpenTrade={onOpenTrade} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Zar yüzündeki noktaların 3x3 ızgaradaki yerleri. */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function Die({ value, rolling }: { value: number; rolling: boolean }) {
  return (
    <span className={`die${rolling ? ' rolling' : ''}`} aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[value]?.includes(i) ? 'pip' : ''} />
      ))}
    </span>
  );
}

/** Yeni atışta yarım saniye zar döner, sonra gerçek sonuç görünür. */
function RollingDice({ dice, seq }: { dice: [number, number]; seq: number }) {
  const [face, setFace] = useState<[number, number]>(dice);
  const [rolling, setRolling] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      setFace(dice);
      return;
    }
    setRolling(true);
    const spin = window.setInterval(
      () => setFace([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]),
      70,
    );
    const stop = window.setTimeout(() => {
      window.clearInterval(spin);
      setFace(dice);
      setRolling(false);
    }, 550);
    return () => {
      window.clearInterval(spin);
      window.clearTimeout(stop);
      setFace(dice);
      setRolling(false);
    };
  }, [seq]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="dice" aria-label={`Zar: ${dice[0]} ve ${dice[1]}`}>
      <Die value={face[0]} rolling={rolling} />
      <Die value={face[1]} rolling={rolling} />
    </div>
  );
}

/** Sıra süresi geri sayımı (2:30 → 0:00); son 20 saniyede kırmızı. */
function TurnClock({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  return (
    <span className={`turn-clock${left <= 20 ? ' hot' : ''}`} title="Sıra süresi">
      ⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </span>
  );
}
