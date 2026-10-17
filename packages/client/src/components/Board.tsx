import { BOARD, type GameState, type Player, type Square } from '@monopoly/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GROUP_COLORS, money, squareColor } from '../theme';
import { Buildings } from './Buildings';
import { CityImage, imageDirFor } from './CityImage';
import { SquareIcon } from './BoardIcons';
import { Pawn } from './Pawn';
import { LogLine } from './LogLine';
import { markBusy } from '../motion';
import { ofName } from '../tr';
import { sfx } from '../sound';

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
      return { name: 'HAPİS', sub: '', short: '' };
    case 'parking':
      return { name: 'OTOPARK', sub: '', short: '' };
    case 'gotojail':
      return { name: 'HAPSE GİT', sub: '', short: '' };
    case 'chance':
      return { name: 'ŞANS', sub: '', short: '' };
    case 'chest':
      return { name: 'KASA', sub: '', short: '' };
    case 'tax':
      return { name: sq.name, sub: '', short: '' };
    case 'station':
      return { name: sq.name.replace(/ Garı$/, ''), sub: money(sq.price), short: '' };
    case 'utility':
      return { name: sq.name, sub: money(sq.price), short: '' };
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
  /** Seçili oyuncu: sadece onun mülkleri renkli, diğer kareler gri */
  focusId?: string | null;
}

const STEP_MS = 150;
/** Zarın yuvarlanma süresi (ms). Piyon bundan sonra yürür. */
const DICE_MS = 1100;
const JUMP_MS = 700;

/** Izgaradaki bir sütun/satırın başlangıcı ve genişliği (1.7fr + 9×1fr + 1.7fr = 12.4). */
function track(i: number): { start: number; size: number } {
  if (i === 1) return { start: 0, size: 1.7 };
  if (i === 11) return { start: 10.7, size: 1.7 };
  return { start: 1.7 + (i - 2), size: 1 };
}

/** Karenin merkezi, tahtanın yüzdesi olarak. */
function centerOf(pos: number): { x: number; y: number } {
  const { row, col } = gridPos(pos);
  const c = track(col);
  const r = track(row);
  return { x: ((c.start + c.size / 2) / 12.4) * 100, y: ((r.start + r.size / 2) / 12.4) * 100 };
}

/** Hapis köşesi (sol alt; x 0–1.7, y 10.7–12.4). Hücre iç tarafta, ziyaret alanı sol ve alt kenarda L şeklinde. */
const JAIL_SQ = 10;
/** Ziyaret şeridinin kalınlığı (ızgara birimi); CSS'teki .jail-cell yüzdesiyle aynı (0.6 / 1.7 ≈ %35). */
const VISIT_W = 0.6;
const unit = (x: number, y: number) => ({ x: (x / 12.4) * 100, y: (y / 12.4) * 100 });
const JAIL_CELL = unit(VISIT_W + (1.7 - VISIT_W) / 2, 10.7 + (1.7 - VISIT_W) / 2);
const VISIT_SPOTS = [
  unit(VISIT_W / 2, 12.4 - VISIT_W / 2),
  unit(0.88, 12.4 - VISIT_W / 2),
  unit(1.4, 12.4 - VISIT_W / 2),
  unit(VISIT_W / 2, 11.58),
  unit(VISIT_W / 2, 11.05),
];

/** Aynı karedeki piyonları biraz yana açar (cqw). */
const SPREAD: [number, number][][] = [
  [[0, 0]],
  [[-1.6, 0], [1.6, 0]],
  [[-1.6, -1.4], [1.6, -1.4], [0, 1.6]],
  [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]],
  [[-1.8, -1.6], [1.8, -1.6], [0, 0], [-1.8, 1.6], [1.8, 1.6]],
  [[-1.8, -1.8], [0, -1.8], [1.8, -1.8], [-1.8, 1.8], [0, 1.8], [1.8, 1.8]],
];

interface Job {
  playerId: string;
  from: number;
  to: number;
  kind: 'walk' | 'back' | 'jump';
}

/** Yürüme yönünde a'dan b'ye kaç kare var. */
function dist(a: number, b: number, kind: 'walk' | 'back'): number {
  return ((kind === 'back' ? a - b : b - a) + 40) % 40;
}

/**
 * Sunucudan gelen hareket kayıtlarını sırayla oynatır: ileri/geri kare kare yürür,
 * hapse gitme ve yer değiştirme uçarak olur. Böylece piyon hiç ışınlanmaz.
 */
function useMoveAnimator(game: GameState) {
  const [shown, setShownState] = useState<Record<string, number>>(() => Object.fromEntries(game.players.map((p) => [p.id, p.position])));
  const [flying, setFlying] = useState<Record<string, boolean>>({});
  // Her yürüme adımında artar; piyon her karede zıplasın diye animasyonu yeniden başlatmak için
  const [hops, setHops] = useState<Record<string, number>>({});
  const lastSeq = useRef<number>(game.moveSeq ?? 0);
  const queue = useRef<Job[]>([]);
  const jumpUntil = useRef(0);
  const lastRoll = useRef(game.rollSeq ?? 0);
  // Gösterilen konum ref'te de tutulur: kuyruk işlemi state updater'ı içinde yapılmaz
  // (StrictMode updater'ı iki kez çağırır, iş iki kez silinip hareket kayıyordu).
  const shownRef = useRef(shown);
  const playersRef = useRef(game.players);
  playersRef.current = game.players;
  const setShown = (next: Record<string, number>) => {
    shownRef.current = next;
    setShownState(next);
  };

  useEffect(() => {
    const fresh = (game.moves ?? []).filter((m) => m.seq > lastSeq.current);
    // Yeni zar atıldıysa piyon zar durana kadar bekler
    let wait = 0;
    if ((game.rollSeq ?? 0) !== lastRoll.current) {
      lastRoll.current = game.rollSeq ?? 0;
      wait = DICE_MS;
      if (fresh.length) jumpUntil.current = Math.max(jumpUntil.current, Date.now() + wait);
    }
    if (fresh.length) {
      lastSeq.current = Math.max(...fresh.map((m) => m.seq));
      for (const m of fresh) queue.current.push({ playerId: m.playerId, from: m.from, to: m.to, kind: m.kind });
      // Kuyruktaki tüm hareketlerin süresi: para animasyonu bundan sonra başlar
      let ms = 0;
      for (const m of fresh) {
        if (m.kind === 'jump') ms += JUMP_MS + STEP_MS;
        else ms += (((m.kind === 'back' ? m.from - m.to : m.to - m.from) + 40) % 40) * STEP_MS + STEP_MS;
      }
      markBusy(ms + wait);
    }
    else if (wait) markBusy(wait);
  }, [game.moveSeq, game.rollSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = window.setInterval(() => {
      if (Date.now() < jumpUntil.current) return;
      const prev = shownRef.current;
      const job = queue.current[0];
      if (!job) {
        // Kuyruk boşsa gerçek konumla eşitle (kayıtsız değişiklikler için)
        setFlying((f) => (Object.keys(f).length ? {} : f));
        let changed = false;
        const next = { ...prev };
        for (const p of playersRef.current) {
          if (next[p.id] !== p.position) {
            next[p.id] = p.position;
            changed = true;
          }
        }
        if (changed) setShown(next);
        return;
      }
      if (job.kind === 'jump') {
        queue.current.shift();
        setFlying((f) => ({ ...f, [job.playerId]: true }));
        setShown({ ...prev, [job.playerId]: job.to });
        jumpUntil.current = Date.now() + JUMP_MS;
        return;
      }
      setFlying((f) => (f[job.playerId] ? { ...f, [job.playerId]: false } : f));
      let cur = prev[job.playerId] ?? job.from;
      // Piyon bu hareketin yolu üstünde değilse (kaçan güncelleme, yeniden bağlanma vb.)
      // tüm tahtayı dolaşmasın: hareketin başladığı kareden yürüsün.
      if (dist(job.from, cur, job.kind) > dist(job.from, job.to, job.kind)) cur = job.from;
      if (cur === job.to) {
        queue.current.shift();
        if (prev[job.playerId] !== cur) setShown({ ...prev, [job.playerId]: cur });
        return;
      }
      const nxt = (cur + (job.kind === 'back' ? -1 : 1) + 40) % 40;
      if (nxt === job.to) queue.current.shift();
      setShown({ ...prev, [job.playerId]: nxt });
      setHops((h) => ({ ...h, [job.playerId]: (h[job.playerId] ?? 0) + 1 }));
      // zıplama animasyonu 0.15 sn; piyon %85'te yere iner
      sfx.step((STEP_MS / 1000) * 0.85);
    }, STEP_MS);
    return () => window.clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { shown, flying, hops };
}

export function Board({ game, me, selected, onSelect, stage, onOpenTrade, turnEndsAt, focusId }: Props) {
  const { shown, flying, hops } = useMoveAnimator(game);
  const playersBySquare = new Map<number, typeof game.players>();
  for (const p of game.players) {
    if (p.bankrupt) continue;
    const at = shown[p.id] ?? p.position;
    playersBySquare.set(at, [...(playersBySquare.get(at) ?? []), p]);
  }
  const ownerColor = (id: string | null) => game.players.find((p) => p.id === id)?.color;

  return (
    <div className="board rb" role="grid" aria-label="Monopoly tahtası">
      {BOARD.map((sq) => {
        const { row, col } = gridPos(sq.id);
        const prop = game.properties[sq.id];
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
              me && prop?.ownerId === me ? 'mine' : '',
              prop && prop.houses > 0 ? 'built' : '',
              prop && prop.houses >= 5 ? 'has-hotel' : '',
              focusId && prop?.ownerId !== focusId ? 'dimmed' : '',
            ].join(' ')}
            style={{ gridRow: row, gridColumn: col, ['--tc' as string]: squareColor(sq.id), ...(owner ? { ['--own' as string]: owner } : {}) }}
            onClick={() => onSelect(sq.id)}
            aria-label={`${sq.name}${ownerP ? `, sahibi ${ownerP.name}` : ''}`}
          >
            {imageDirFor(sq.kind) && <CityImage name={sq.name} dir={imageDirFor(sq.kind)!} />}
            {sq.kind === 'property' && (
              <span
                className={`strip${prop && prop.houses > 0 ? ' built' : ''}`}
                style={{ ['--gc' as string]: GROUP_COLORS[sq.group] }}
              >
                {prop && prop.houses > 0 && <Buildings houses={prop.houses} />}
              </span>
            )}
            {owner && <span className="own-band" aria-hidden="true" />}
            {sq.kind === 'jail' ? (
              <>
                {/* Sağ üstte hücre; altında ve solunda L şeklinde ziyaretçi yazısı */}
                <span className="jail-cell">
                  <SquareIcon sq={sq} />
                  <span className="sq-name">HAPİS</span>
                </span>
                {(['visit-bottom', 'visit-left'] as const).map((k) => (
                  <span key={k} className={`visit-label ${k}`}>
                    <span className="vt">
                      <span className="full">ZİYARETÇİ</span>
                      <span className="short">ZİYARET</span>
                    </span>
                  </span>
                ))}
              </>
            ) : (
            <span className="face">
              <span className="mid">
                {sq.kind !== 'property' && <SquareIcon sq={sq} />}
                <span
                  className="sq-name"
                  style={{ ['--len' as string]: Math.max(5, ...text.name.split(' ').map((w) => w.length)) }}
                >
                  {text.name}
                </span>
              </span>
              {text.sub && (
                <span className="price" style={owner ? { background: `color-mix(in srgb, ${owner} 30%, #0b0820)` } : undefined}>
                  {prop?.mortgaged ? 'İPOTEK' : text.sub}
                </span>
              )}
            </span>
            )}
          </button>
        );
      })}
      <div className="token-layer" aria-hidden="true">
        {[...playersBySquare.entries()].flatMap(([pos, list]) =>
          list.map((p, i) => {
            let c = centerOf(pos);
            let [dx, dy] = (SPREAD[Math.min(list.length, 6) - 1] ?? SPREAD[0]!)[i] ?? [0, 0];
            if (pos === JAIL_SQ) {
              // Hapisteki piyon hücreye, ziyaretçi dış kenardaki ziyaret alanına
              const group = list.filter((x) => x.inJail === p.inJail);
              const k = group.indexOf(p);
              if (p.inJail) {
                c = JAIL_CELL;
                [dx, dy] = (SPREAD[Math.min(group.length, 6) - 1] ?? SPREAD[0]!)[k] ?? [0, 0];
              } else {
                c = VISIT_SPOTS[k % VISIT_SPOTS.length]!;
                [dx, dy] = k >= VISIT_SPOTS.length ? [0.8, -0.8] : [0, 0];
              }
            }
            const hop = hops[p.id] ?? 0;
            const classes = [
              'piece',
              p.id === game.currentPlayerId ? 'active' : '',
              flying[p.id] ? 'flying' : '',
              p.id === me ? 'mine' : '',
              // iki ayrı animasyon adı sırayla: her adımda animasyon baştan başlar
              hop > 0 && !flying[p.id] ? `hop-${hop % 2}` : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <span
                key={p.id}
                className={classes}
                style={{
                  left: `${c.x}%`,
                  top: `${c.y}%`,
                  ['--dx' as string]: `${dx}cqw`,
                  ['--dy' as string]: `${dy}cqw`,
                  ['--pc' as string]: p.color,
                }}
                title={p.name}
              >
                <Pawn pawn={p.pawn} color="#ffffff" />
              </span>
            );
          }),
        )}
      </div>
      <div className="center">
        <Dice game={game} me={me} stage={stage} onOpenTrade={onOpenTrade} turnEndsAt={turnEndsAt ?? null} />
      </div>
    </div>
  );
}

function Dice({
  game,
  me,
  stage,
  onOpenTrade,
  turnEndsAt,
}: {
  game: GameState;
  me: string | null;
  stage?: ReactNode;
  onOpenTrade?: (id: number) => void;
  turnEndsAt: number | null;
}) {
  // Tur geçince motor zarı temizler; son atılan zar ortada görünmeye devam etsin
  const lastDice = useRef<[number, number] | null>(game.dice);
  const initialSeq = useRef(game.rollSeq ?? 0);
  if (game.dice) lastDice.current = game.dice;
  const dice = game.dice ?? lastDice.current;
  const current = game.players.find((p) => p.id === game.currentPlayerId);
  const recent = game.log.slice(-5).reverse();
  const seq = game.rollSeq ?? 0;
  const startRoll = game.phase === 'start-roll';
  // Kart kapanırken alan küçülene kadar son kart içeride görünmeye devam etsin
  const lastCardRef = useRef(game.lastCard);
  const cardSeq = useRef(seq);
  if (game.lastCard) {
    lastCardRef.current = game.lastCard;
    cardSeq.current = seq;
  }
  const shownCard = game.lastCard ?? lastCardRef.current;

  // Kart, piyon Şans/Kasa karesine vardığı an açılır (ses de o an). Süre, piyon animatörüyle aynı hesap:
  // zar süresi + o kareye kadarki hareketler (adım × STEP_MS + STEP_MS).
  const [revealed, setRevealed] = useState<number | null>(() => (game.lastCard ? seq : null));
  const seenMoveSeq = useRef(game.moveSeq ?? 0);
  const seenRoll = useRef(seq);
  const pendingCard = useRef<number | null>(null);
  useEffect(() => {
    const fresh = (game.moves ?? []).filter((m) => m.seq > seenMoveSeq.current);
    const rolled = seq !== seenRoll.current;
    seenMoveSeq.current = game.moveSeq ?? 0;
    seenRoll.current = seq;
    if (!game.lastCard || revealed === seq || pendingCard.current === seq) return;
    let ms = rolled ? DICE_MS : 0;
    for (const m of fresh) {
      ms += m.kind === 'jump' ? JUMP_MS + STEP_MS : dist(m.from, m.to, m.kind) * STEP_MS + STEP_MS;
      const k = BOARD[m.to]!.kind;
      if (k === 'chance' || k === 'chest') break;
    }
    pendingCard.current = seq;
    const key = seq;
    window.setTimeout(() => {
      if (pendingCard.current !== key) return;
      pendingCard.current = null;
      setRevealed(key);
      sfx.card();
    }, ms);
  }, [game.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const cardOpen = !!game.lastCard && revealed === cardSeq.current;
  return (
    <div className={`center-inner cz${startRoll ? ' cz-start' : ''}`}>
      {/* 1. Sıra başlığı */}
      <div className="cz-turn">
        {startRoll ? (
          <b className="start-title">Kim başlayacak?</b>
        ) : (
          current &&
          game.phase !== 'finished' && (
            <div className={`turn-head${current.id === me ? ' mine' : ''}`} style={{ ['--pc' as string]: current.color }}>
              <i className="pawn-badge">
                <Pawn pawn={current.pawn} color={current.color} size="100%" />
              </i>
              <span className="th-name">{current.id === me ? 'Sıra sende' : `${ofName(current.name)} sırası`}</span>
              {turnEndsAt && <TurnClock endsAt={turnEndsAt} />}
            </div>
          )
        )}
      </div>

      {/* 2. Zar sahnesi: sabit yükseklik, atışta içerik zıplamaz */}
      <div className="cz-dice">
        {dice && <RollingDice dice={dice} seq={seq} initialSeq={initialSeq.current} />}
        {dice && (
          <span key={seq} className={`dice-total${dice[0] === dice[1] ? ' double' : ''}${seq === initialSeq.current ? ' still' : ''}`}>
            {dice[0] + dice[1]}
            {dice[0] === dice[1] && <b>ÇİFT</b>}
          </span>
        )}
      </div>

      {/* Sıra belirleme: zarların hemen altında oyuncu hapları */}
      {startRoll && (
        <div className="start-rolls">
          {(game.startGroups.find((g) => g.length > 1) ?? []).map((id) => {
            const p = game.players.find((x) => x.id === id);
            const v = game.startRolls[id];
            return (
              <span key={id} className={id === game.lastRollBy ? 'sr last' : 'sr'} style={{ ['--pc' as string]: p?.color }}>
                <i className="dot" style={{ background: p?.color }} />
                {p?.name}
                <b>{v ?? '…'}</b>
              </span>
            );
          })}
        </div>
      )}

      {/* 3. Kart alanı: sadece kart gelince yumuşakça açılır, kapanırken son kart içeride kalır */}
      <div className={`cz-card${cardOpen ? ' open' : ''}`} aria-hidden={!cardOpen}>
        <div className="cz-card-in">
          {shownCard && (revealed === cardSeq.current || !game.lastCard) && (
            <div key={cardSeq.current} className={`drawn drawn-${shownCard.deck}`}>
              <div className="drawn-head">
                {(() => {
                  const deckSq = BOARD.find((s) => s.kind === shownCard.deck);
                  return deckSq ? <SquareIcon sq={deckSq} /> : null;
                })()}
                <b>{shownCard.deck === 'chance' ? 'ŞANS' : 'KASA'}</b>
              </div>
              <p className="drawn-text">{shownCard.text}</p>
            </div>
          )}
        </div>
      </div>

      {/* 4. Hamle paneli */}
      {stage && <div className="stage">{stage}</div>}

      {/* 5. Günlük */}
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

/** Küpün hangi yüzü öne bakınca hangi değer görünür (ön 1, arka 6, sağ 3, sol 4, üst 5, alt 2). */
const FACE_ROT: Record<number, [number, number]> = {
  1: [0, 0],
  6: [0, 180],
  3: [0, -90],
  4: [0, 90],
  5: [-90, 0],
  2: [90, 0],
};
const FACES: { v: number; cls: string }[] = [
  { v: 1, cls: 'f-front' },
  { v: 6, cls: 'f-back' },
  { v: 3, cls: 'f-right' },
  { v: 4, cls: 'f-left' },
  { v: 5, cls: 'f-top' },
  { v: 2, cls: 'f-bottom' },
];

function Cube({ value, toss, idx }: { value: number; toss: number; idx: number }) {
  const [bx, by] = FACE_ROT[value] ?? [0, 0];
  // Her atışta biraz farklı takla: başlangıç açısı atış numarasına göre değişir
  const kx = 2 + ((toss + idx) % 2);
  const ky = 1 + ((toss * 7 + idx * 3) % 2);
  const dir = idx === 0 ? 1 : -1;
  // Durunca doğal atılmış zar gibi hafif açılı: her atışta küçük aralıkta farklı (Z ±12°, Y ±12°, hafif yukarıdan bakış).
  // Açı sonuç yüzünün dönüşünden sonra uygulanır, öne bakan sayı değişmez.
  const rnd = (salt: number) => {
    const x = Math.sin((toss + 1) * 12.9898 + idx * 78.233 + salt * 37.719) * 43758.5453;
    return x - Math.floor(x); // 0..1, atışa ve zara göre sabit
  };
  const view = `rotateZ(${((rnd(1) * 2 - 1) * 12).toFixed(1)}deg) rotateX(${(-12 - rnd(2) * 10).toFixed(1)}deg) rotateY(${((rnd(3) * 2 - 1) * 12).toFixed(1)}deg)`;
  const to = `${view} rotateX(${bx}deg) rotateY(${by}deg) rotateZ(0deg)`;
  const from = `${view} rotateX(${bx - kx * 360 - 40}deg) rotateY(${by + dir * (ky * 360 + 55)}deg) rotateZ(${dir * 360}deg)`;
  return (
    <span key={toss} className={`die3d${toss ? ' toss' : ''} d${idx}`} aria-hidden="true">
      <span className="die3d-shadow" />
      <span className="cube" style={{ ['--to' as string]: to, ['--from' as string]: from }}>
        {FACES.map((f) => (
          <span key={f.v} className={`face3d ${f.cls}`}>
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} className={PIPS[f.v]!.includes(i) ? 'pip' : ''} />
            ))}
          </span>
        ))}
        <span className="core cx" />
        <span className="core cy" />
        <span className="core c0" />
      </span>
    </span>
  );
}

/** İki 3B zar: her atışta havaya atılır, takla atar ve gerçek sonuçla durur. */
function RollingDice({ dice, seq, initialSeq }: { dice: [number, number]; seq: number; initialSeq: number }) {
  // Sayfa açıldığında görünen eski zar atılmaz; sonraki her atış animasyonlu
  const tossKey = seq === initialSeq ? 0 : seq;
  return (
    <div className="dice3d" aria-label={`Zar: ${dice[0]} ve ${dice[1]}`}>
      <Cube key={`a${tossKey}`} value={dice[0]} toss={tossKey} idx={0} />
      <Cube key={`b${tossKey}`} value={dice[1]} toss={tossKey} idx={1} />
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
