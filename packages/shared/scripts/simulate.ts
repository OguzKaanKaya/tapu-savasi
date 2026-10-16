import {
  BOARD,
  GROUP_SQUARES,
  applyAction,
  createGame,
  isOwnable,
  type Action,
  type GameState,
  type Settings,
} from '../src';

/** Tohumlu rastgele sayı üreteci (mulberry32). */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;
const die = (rng: Rng) => 1 + Math.floor(rng() * 6);
const dice = (rng: Rng): [number, number] => [die(rng), die(rng)];

function pickOwned(state: GameState, playerId: string): number[] {
  return Object.values(state.properties)
    .filter((p) => p.ownerId === playerId)
    .map((p) => p.squareId);
}

/** Değişmezleri kontrol eder; ihlal varsa hata fırlatır. */
export function checkInvariants(state: GameState) {
  const ids = new Set(state.players.map((p) => p.id));
  for (const p of state.players) {
    if (!Number.isInteger(p.cash) || p.cash < 0) throw new Error(`${p.name} parası geçersiz: ${p.cash}`);
    if (p.position < 0 || p.position > 39) throw new Error('Pozisyon dışarıda');
    if (p.bankrupt && pickOwned(state, p.id).length > 0) throw new Error('İflas eden oyuncunun mülkü var');
  }
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId && !ids.has(prop.ownerId)) throw new Error('Geçersiz sahip');
    if (prop.houses < 0 || prop.houses > 5) throw new Error('Ev sayısı geçersiz');
    if (prop.mortgaged && prop.houses > 0) throw new Error('İpotekli arsada ev var');
    if (!prop.ownerId && (prop.houses > 0 || prop.mortgaged)) throw new Error('Sahipsiz arsada durum var');
    const sq = BOARD[prop.squareId]!;
    if (!isOwnable(sq)) throw new Error('Mülk olmayan kare');
    if (sq.kind !== 'property' && prop.houses > 0) throw new Error('İstasyon/şirkette ev var');
  }
  if ((state.phase === 'debt') !== (state.debts.length > 0)) throw new Error('Borç durumu tutarsız');
  if ((state.phase === 'auction') !== (state.auction !== null)) throw new Error('Açık artırma tutarsız');
  if (state.phase === 'finished' && !state.winnerId) throw new Error('Kazanan yok');
}

function tryApply(state: GameState, action: Action): GameState | null {
  const r = applyAction(state, action);
  return r.ok ? r.state : null;
}

/** Bot bir adım oynar ve yeni durumu döner. */
function botStep(state: GameState, rng: Rng): GameState {
  const cur = state.players.find((p) => p.id === state.currentPlayerId)!;
  const must = (a: Action): GameState => {
    const r = applyAction(state, a);
    if (!r.ok) throw new Error(`Bot geçersiz hamle yaptı (${a.type}): ${r.error}`);
    return r.state;
  };

  switch (state.phase) {
    case 'start-roll': {
      const group = state.startGroups.find((g) => g.length > 1)!;
      const who = group.find((id) => state.startRolls[id] === undefined)!;
      return must({ type: 'start-roll', playerId: who, dice: dice(rng) });
    }
    case 'roll':
    case 'end-turn': {
      if (rng() < 0.7) {
        const owned = pickOwned(state, cur.id).sort(() => rng() - 0.5);
        for (const sq of owned) {
          const next = tryApply(state, { type: 'build-house', playerId: cur.id, squareId: sq });
          if (next) return next;
        }
      }
      // Bazen ipotekleri kaldır
      if (rng() < 0.3) {
        for (const sq of pickOwned(state, cur.id)) {
          const next = tryApply(state, { type: 'unmortgage', playerId: cur.id, squareId: sq });
          if (next) return next;
        }
      }
      return state.phase === 'roll'
        ? must({ type: 'roll', playerId: cur.id, dice: dice(rng) })
        : must({ type: 'end-turn', playerId: cur.id });
    }
    case 'decision': {
      const sq = BOARD[cur.position]!;
      const price = isOwnable(sq) ? sq.price : 0;
      return cur.cash >= price && rng() < 0.9
        ? must({ type: 'buy', playerId: cur.id })
        : must({ type: 'decline', playerId: cur.id });
    }
    case 'auction': {
      let s = state;
      for (const p of state.players) {
        if (p.bankrupt || rng() < 0.4) continue;
        const auc = s.auction!;
        const min = auc.highBidderId === null ? auc.startBid : auc.highBid + 1;
        const max = Math.min(p.cash, Math.floor(auc.startBid * 2.4));
        if (max < min) continue;
        const amount = min + Math.floor(rng() * (max - min + 1));
        s = tryApply(s, { type: 'bid', playerId: p.id, amount }) ?? s;
      }
      const r = applyAction(s, { type: 'auction-end' });
      if (!r.ok) throw new Error(r.error);
      return r.state;
    }
    case 'jail': {
      if (cur.jailCards > 0) return must({ type: 'jail-card', playerId: cur.id });
      if (cur.cash >= 300 && rng() < 0.5) return must({ type: 'jail-pay', playerId: cur.id });
      return must({ type: 'jail-roll', playerId: cur.id, dice: dice(rng) });
    }
    case 'choose': {
      const c = state.pendingChoice!;
      const opt = c.options[Math.floor(rng() * c.options.length)]!;
      return must(
        c.kind === 'swap'
          ? { type: 'choose', playerId: c.playerId, targetId: String(opt) }
          : { type: 'choose', playerId: c.playerId, squareId: Number(opt) },
      );
    }
    case 'debt': {
      const debt = state.debts[0]!;
      const id = debt.debtorId;
      const p = state.players.find((x) => x.id === id)!;
      if (p.cash >= debt.amount) return must({ type: 'pay-debt', playerId: id });
      // Önce ev sat, sonra ipotek et
      for (const sq of pickOwned(state, id)) {
        const s1 = tryApply(state, { type: 'sell-house', playerId: id, squareId: sq });
        if (s1) return s1;
      }
      for (const sq of pickOwned(state, id)) {
        const s2 = tryApply(state, { type: 'mortgage', playerId: id, squareId: sq });
        if (s2) return s2;
      }
      return must({ type: 'declare-bankruptcy', playerId: id });
    }
    default:
      throw new Error(`Beklenmeyen faz: ${state.phase}`);
  }
}

export interface SimResult {
  finished: boolean;
  steps: number;
  winnerId: string | null;
  state: GameState;
}

export function simulateGame(
  seed: number,
  playerCount = 4,
  settings: Partial<Settings> = {},
  maxSteps = 8000,
  /** Takas henüz yok; oyunların bitmesi için renk gruplarını oyunculara baştan dağıt. */
  preassign = false,
): SimResult {
  const rng = makeRng(seed);
  const colors = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];
  const players = Array.from({ length: playerCount }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Bot ${i + 1}`,
    color: colors[i]!,
  }));
  let state = createGame('SIM', 'p1', players, settings);
  if (preassign) {
    const groups = Object.values(GROUP_SQUARES).sort(() => rng() - 0.5);
    groups.forEach((sqs, i) => {
      for (const id of sqs) state.properties[id]!.ownerId = players[i % playerCount]!.id;
    });
  }
  let steps = 0;
  while (state.phase !== 'finished' && steps < maxSteps) {
    state = botStep(state, rng);
    checkInvariants(state);
    steps++;
  }
  return { finished: state.phase === 'finished', steps, winnerId: state.winnerId, state };
}

// Komut satırından: npm run sim -- 100
const isMain = process.argv[1]?.endsWith('simulate.ts');
if (isMain) {
  const n = Number(process.argv[2] ?? 100);
  let finished = 0;
  let totalSteps = 0;
  for (let seed = 1; seed <= n; seed++) {
    const r = simulateGame(seed, 2 + (seed % 5), { autoAuction: seed % 2 === 0 }, 8000, seed % 3 !== 0);
    if (r.finished) finished++;
    totalSteps += r.steps;
  }
  console.log(`${n} oyun simüle edildi, ${finished} tanesi bitti, ortalama ${Math.round(totalSteps / n)} adım.`);
}
