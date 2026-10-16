import {
  BOARD,
  BOARD_SIZE,
  GROUP_SQUARES,
  JAIL_POSITION,
  isOwnable,
  mortgageValue,
  type OwnableSquare,
} from '../board';
import {
  DEFAULT_SETTINGS,
  type Action,
  type ApplyResult,
  type GameState,
  type Player,
  type PlayerStats,
  type Trade,
  type TradeRecord,
  type Settings,
} from '../types';
import { CARDS, shuffledDeck, type DeckName } from '../cards';
import { computeRent, ownsFullGroup } from './rent';
import type { CapScope, Capitulation, TradeBundle } from '../types';

export interface NewPlayer {
  id: string;
  name: string;
  color: string;
  pawn?: string;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** Yeni oyun kurar. Önce sıra belirleme zarları atılır. */
export function createGame(
  roomCode: string,
  hostId: string,
  newPlayers: NewPlayer[],
  settings: Partial<Settings> = {},
  rng: () => number = Math.random,
): GameState {
  if (newPlayers.length < MIN_PLAYERS || newPlayers.length > MAX_PLAYERS) {
    throw new Error(`Oyuncu sayısı ${MIN_PLAYERS}-${MAX_PLAYERS} arasında olmalı`);
  }
  const s: Settings = { ...DEFAULT_SETTINGS, ...settings };
  const players: Player[] = newPlayers.map((p) => ({
    ...p,
    cash: s.startingCash,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailCards: 0,
    bankrupt: false,
    connected: true,
  }));
  const properties: GameState['properties'] = {};
  for (const sq of BOARD) {
    if (isOwnable(sq)) {
      properties[sq.id] = { squareId: sq.id, ownerId: null, houses: 0, mortgaged: false };
    }
  }
  return {
    roomCode,
    hostId,
    settings: s,
    phase: 'start-roll',
    players,
    currentPlayerId: players[0]!.id,
    properties,
    dice: null,
    doublesCount: 0,
    extraRoll: false,
    pendingMove: null,
    startGroups: [players.map((p) => p.id)],
    startRolls: {},
    debts: [],
    auction: null,
    builtThisTurn: [],
    decks: { chance: shuffledDeck('chance', rng, s.groupCards), chest: shuffledDeck('chest', rng, s.groupCards) },
    jailCardOut: { chance: false, chest: false },
    lastCard: null,
    trades: [],
    moves: [],
    moveSeq: 0,
    capitulations: [],
    nextCapId: 1,
    rollSeq: 0,
    eliminated: [],
    winnerId: null,
    log: ['Oyun kuruldu. Sıra belirlemek için herkes zar atsın.'],
    version: 0,
  };
}

/** Kural motorunun tek giriş noktası: saf fonksiyon, eski durumu değiştirmez. */
export function applyAction(prev: GameState, action: Action): ApplyResult {
  const state = structuredClone(prev);
  let error: string | null;
  try {
    error = handle(state, action);
    // Borçluların parası 0'ın üstüne çıktıysa borç kendiliğinden kapanır
    if (!error) settleDebts(state);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  if (error) return { ok: false, error };
  state.version += 1;
  return { ok: true, state };
}

// ---------------------------------------------------------------- yardımcılar

const LOG_LIMIT = 60;

function log(state: GameState, msg: string) {
  state.logKey = undefined;
  state.logItems = undefined;
  state.log.push(msg);
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

const lastLog = (state: GameState) => state.log[state.log.length - 1] ?? '';

/** Son satıra ekler (aynı olayın devamı). */
function appendLog(state: GameState, text: string) {
  if (state.log.length === 0) return log(state, text.trim());
  state.log[state.log.length - 1] += text;
}

/** Art arda gelen aynı tür olayları tek satırda toplar: "Oğuz ev yaptı: Kars, Sivas". */
function logGroup(state: GameState, key: string, prefix: string, item: string) {
  if (state.logKey === key && state.logItems && lastLog(state).startsWith(prefix)) {
    state.logItems.push(item);
    // Aynı öğe birden çok kez geçtiyse "Gaziantep (ev) ×2" diye say
    const counts = new Map<string, number>();
    for (const it of state.logItems) counts.set(it, (counts.get(it) ?? 0) + 1);
    const parts = [...counts].map(([it, n]) => (n > 1 ? `${it} ×${n}` : it));
    state.log[state.log.length - 1] = `${prefix}${parts.join(', ')}.`;
    return;
  }
  log(state, `${prefix}${item}.`);
  state.logKey = key;
  state.logItems = [item];
}

function player(state: GameState, id: string): Player {
  const p = state.players.find((x) => x.id === id);
  if (!p) throw new Error('Oyuncu bulunamadı');
  return p;
}

function current(state: GameState): Player {
  return player(state, state.currentPlayerId);
}

export function activePlayers(state: GameState): Player[] {
  return state.players.filter((p) => !p.bankrupt);
}

function validDice(d: [number, number]): boolean {
  return d.every((v) => Number.isInteger(v) && v >= 1 && v <= 6);
}

function ownable(squareId: number): OwnableSquare | null {
  const sq = BOARD[squareId];
  return sq && isOwnable(sq) ? sq : null;
}

/** Çözümden sonra tur nasıl devam eder: çift attıysa tekrar zar, yoksa tur sonu. */
function afterResolve(state: GameState) {
  state.phase = state.extraRoll ? 'roll' : 'end-turn';
}

/**
 * Parayı öder. Parası yetmezse para eksiye düşer: elindeki kadarı hemen alacaklıya gider,
 * kalanı borç olarak durur ve oyuncu satıp ipotek ederek parasını 0'ın üstüne çıkarmalıdır.
 * Borç açıldıysa false döner.
 */
function charge(
  state: GameState,
  debtorId: string,
  creditorId: string | null,
  amount: number,
  reason: string,
  splitAmong?: string[],
): boolean {
  const debtor = player(state, debtorId);
  const toName = splitAmong?.length ? 'herkese' : creditorId ? player(state, creditorId).name : 'bankaya';
  const paidNow = Math.max(0, Math.min(debtor.cash, amount));
  const debt = { debtorId, creditorId, amount, reason, ...(splitAmong?.length ? { splitAmong } : {}) };
  debtor.cash -= amount;
  payCreditors(state, debt, paidNow);
  if (debtor.cash >= 0) {
    const prev = lastLog(state);
    const sameEvent =
      prev.startsWith(debtor.name) &&
      (prev.endsWith(`→ ${reason}`) || (reason.endsWith(' kartı') && prev.includes(`→ ${reason.replace(' kartı', '')}`)));
    if (sameEvent) appendLog(state, ` (${toName} ${amount} ödedi)`);
    else log(state, `${debtor.name} → ${splitAmong?.length ? 'herkes' : creditorId ? toName : 'banka'}: ${amount} ödedi (${reason}).`);
    return true;
  }
  openDebt(state, { ...debt, amount: amount - paidNow });
  return false;
}

/** Piyon hareketini kaydeder (arayüz animasyonu). */
function recordMove(state: GameState, p: Player, from: number, to: number, kind: 'walk' | 'back' | 'jump') {
  if (from === to) return;
  const seq = (state.moveSeq ?? 0) + 1;
  state.moveSeq = seq;
  const moves = (state.moves ??= []);
  moves.push({ seq, playerId: p.id, from, to, kind });
  if (moves.length > 30) moves.splice(0, moves.length - 30);
}

function sendToJail(state: GameState, p: Player, reason?: string) {
  st(state, p.id).jailed += 1;
  recordMove(state, p, p.position, JAIL_POSITION, 'jump');
  p.position = JAIL_POSITION;
  p.inJail = true;
  p.jailTurns = 0;
  state.extraRoll = false;
  if (reason) log(state, `${p.name} hapse gitti (${reason}).`);
  else if (lastLog(state).startsWith(p.name)) appendLog(state, ' Hapse gitti.');
  else log(state, `${p.name} hapse gitti.`);
}

function nextTurn(state: GameState) {
  const order = state.players;
  let idx = order.findIndex((p) => p.id === state.currentPlayerId);
  const skips = (state.skipTurns ??= {});
  for (let i = 0; i < order.length * 3; i++) {
    idx = (idx + 1) % order.length;
    const cand = order[idx]!;
    if (cand.bankrupt) continue;
    // "Bir tur bekle" kartı: sırası gelince atlanır
    if ((skips[cand.id] ?? 0) > 0) {
      skips[cand.id]! -= 1;
      log(state, `${cand.name} bu tur bekliyor.`);
      continue;
    }
    break;
  }
  const next = order[idx]!;
  state.currentPlayerId = next.id;
  state.doublesCount = 0;
  state.extraRoll = false;
  state.builtThisTurn = [];
  state.lastCard = null;
  state.dice = null;
  state.phase = next.inJail ? 'jail' : 'roll';
  state.turnNo = (state.turnNo ?? 0) + 1;
  snapshot(state);
  log(state, `Sıra ${next.name} oyuncusunda.`);
}

/** Oyuncunun toplam varlığı: nakit + arsa (ipotekliyse ipotek değeri) + yapı maliyeti. */
export function netWorth(state: GameState, id: string): number {
  const p = state.players.find((x) => x.id === id);
  if (!p || p.bankrupt) return 0;
  let total = p.cash;
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== id) continue;
    const sq = BOARD[prop.squareId]!;
    if (!isOwnable(sq)) continue;
    total += prop.mortgaged ? mortgageValue(sq) : sq.price;
    if (sq.kind === 'property') total += prop.houses * sq.houseCost;
  }
  return total;
}

/** İstatistik kaydı (eski kayıtlarda yoksa oluşturur). */
function st(state: GameState, id: string): PlayerStats {
  const all = (state.stats ??= {});
  return (all[id] ??= { rentPaid: 0, rentReceived: 0, doubles: 0, jailed: 0, bought: 0, cards: 0, passedGo: 0, maxWorth: 0, trades: 0 });
}

/** Grafik için o anki varlıkları kaydeder (en fazla ~240 nokta). */
function snapshot(state: GameState) {
  const w: Record<string, number> = {};
  for (const p of state.players) {
    w[p.id] = netWorth(state, p.id);
    const s = st(state, p.id);
    s.maxWorth = Math.max(s.maxWorth, w[p.id]!);
  }
  const h = (state.history ??= []);
  h.push({ turn: state.turnNo ?? h.length, w });
  if (h.length > 240) state.history = h.filter((_, i) => i % 2 === 0 || i === h.length - 1);
}

function checkWinner(state: GameState): boolean {
  const alive = activePlayers(state);
  if (alive.length === 1) {
    state.phase = 'finished';
    snapshot(state);
    state.debts = [];
    state.pendingChoice = null;
    for (const t of state.trades ?? []) setTradeStatus(state, t.id, 'void');
    state.trades = [];
    state.auction = null;
    state.winnerId = alive[0]!.id;
    log(state, `${alive[0]!.name} oyunu kazandı!`);
    return true;
  }
  return false;
}

/** Piyonu ilerletir, Başlangıç maaşını verir ve geldiği kareyi uygular. */
function moveBy(state: GameState, p: Player, steps: number) {
  const target = p.position + steps;
  const passedGo = target >= BOARD_SIZE;
  if (passedGo) p.cash += state.settings.passGoBonus;
  recordMove(state, p, p.position, target % BOARD_SIZE, 'walk');
  p.position = target % BOARD_SIZE;
  resolveSquare(state, p, { passedGo });
}

interface LandOpts {
  /** Kartla gelinen istasyonda kira 2 kat. */
  stationX2?: boolean;
  /** Kartla gelinen şirkette kira zarın 10 katı. */
  utilityTen?: boolean;
  /** Bu harekette Başlangıç'tan geçti (günlük için). */
  passedGo?: boolean;
}

function resolveSquare(state: GameState, p: Player, opts: LandOpts = {}) {
  const sq = BOARD[p.position]!;
  if (opts.passedGo) st(state, p.id).passedGo += 1;
  const go = opts.passedGo
    ? sq.kind === 'go'
      ? ` (+${state.settings.passGoBonus})`
      : ` (Başlangıç'tan geçti, +${state.settings.passGoBonus})`
    : '';
  const last = lastLog(state);
  if (last.startsWith(`${p.name} `) && last.includes('zar attı') && !last.includes('→')) appendLog(state, ` → ${sq.name}${go}`);
  else log(state, `${p.name} → ${sq.name}${go}`);
  switch (sq.kind) {
    case 'go':
    case 'jail':
    case 'parking':
      break;
    case 'gotojail':
      sendToJail(state, p);
      break;
    case 'chance':
    case 'chest':
      if (!drawCard(state, p, sq.kind)) return;
      break;
    case 'tax':
      if (!charge(state, p.id, null, sq.amount, sq.name)) return;
      break;
    default: {
      const prop = state.properties[sq.id]!;
      if (!prop.ownerId) {
        state.phase = 'decision';
        return;
      }
      if (prop.ownerId !== p.id && !prop.mortgaged) {
        let rent = computeRent(state, sq.id);
        if (opts.stationX2 && sq.kind === 'station') rent *= 2;
        if (opts.utilityTen && sq.kind === 'utility') rent = (state.dice ? state.dice[0] + state.dice[1] : 7) * 10;
        const owner = player(state, prop.ownerId);
        rent = applyCapitulation(state, p, owner, sq.id, rent);
        if (rent > 0) {
          // Kira her zaman borç olarak açılır: kiracı öder ya da kira yerine takas teklif eder.
          if (!charge(state, p.id, owner.id, rent, `${sq.name} kirası`)) return;
        }
      }
    }
  }
  afterResolve(state);
}

/** Ön tanım: kartın sonucu oyunu bekletiyorsa (borç, karar) false döner. */
function drawCard(state: GameState, p: Player, deck: DeckName): boolean {
  let order = state.decks[deck];
  if (order.length === 0) order = state.decks[deck] = shuffledDeck(deck, () => 0.999999, state.settings.groupCards ?? false);
  const idx = order.shift()!;
  const card = CARDS[deck][idx]!;
  const e = card.effect;
  const title = deck === 'chance' ? 'Şans' : 'Kasa';
  state.lastCard = { deck, text: card.text, playerId: p.id };
  st(state, p.id).cards += 1;
  const prev = lastLog(state);
  if (prev.startsWith(p.name) && prev.includes(`→ ${title}`) && !prev.includes(`${title}:`)) appendLog(state, ` — ${card.text}`);
  else log(state, `${title}: ${card.text}`);
  if (e.k === 'jailcard') {
    state.jailCardOut[deck] = true;
    p.jailCards += 1;
  } else {
    order.push(idx);
  }

  switch (e.k) {
    case 'collect':
      p.cash += e.amount;
      return true;
    case 'pay':
      return charge(state, p.id, null, e.amount, `${title} kartı`);
    case 'jailcard':
      return true;
    case 'jail':
      sendToJail(state, p);
      return true;
    case 'advance': {
      const passedGo = e.to < p.position;
      if (passedGo) p.cash += state.settings.passGoBonus;
      recordMove(state, p, p.position, e.to, 'walk');
      p.position = e.to;
      resolveSquare(state, p, { passedGo });
      return false; // resolveSquare faz/ek işlemleri kendisi ayarlar
    }
    case 'back':
      recordMove(state, p, p.position, (p.position - e.steps + BOARD_SIZE) % BOARD_SIZE, 'back');
      p.position = (p.position - e.steps + BOARD_SIZE) % BOARD_SIZE;
      resolveSquare(state, p);
      return false;
    case 'nearest': {
      let pos = p.position;
      for (let i = 0; i < BOARD_SIZE; i++) {
        pos = (pos + 1) % BOARD_SIZE;
        if (BOARD[pos]!.kind === e.what) break;
      }
      const passedGo = pos < p.position;
      if (passedGo) p.cash += state.settings.passGoBonus;
      recordMove(state, p, p.position, pos, 'walk');
      p.position = pos;
      resolveSquare(state, p, e.what === 'station' ? { stationX2: true, passedGo } : { utilityTen: true, passedGo });
      return false;
    }
    case 'repairs': {
      let total = 0;
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId !== p.id) continue;
        total += prop.houses === 5 ? e.hotel : prop.houses * e.house;
      }
      if (total === 0) return true;
      return charge(state, p.id, null, total, `${title} kartı`);
    }
    case 'payEach': {
      const others = activePlayers(state).filter((o) => o.id !== p.id);
      const total = e.amount * others.length;
      if (total === 0) return true;
      return charge(state, p.id, null, total, 'Başkanlık ödemesi', others.map((o) => o.id));
    }
    case 'payPct': {
      const amount = Math.floor((p.cash * e.pct) / 100);
      if (amount <= 0) return true;
      p.cash -= amount;
      appendLog(state, ` (bankaya ${amount} ödedi)`);
      return true;
    }
    case 'forward': {
      const target = p.position + e.steps;
      const passedGo = target >= BOARD_SIZE;
      if (passedGo) p.cash += state.settings.passGoBonus;
      recordMove(state, p, p.position, target % BOARD_SIZE, 'walk');
      p.position = target % BOARD_SIZE;
      resolveSquare(state, p, { passedGo });
      return false;
    }
    case 'gotoRichest': {
      const rich = richestOther(state, p);
      if (!rich || rich.position === p.position) return true;
      const passedGo = rich.position < p.position;
      if (passedGo) p.cash += state.settings.passGoBonus;
      log(state, `${p.name}, ${rich.name} oyuncusunun yanına gidiyor.`);
      recordMove(state, p, p.position, rich.position, 'walk');
      p.position = rich.position;
      resolveSquare(state, p, { passedGo });
      return false;
    }
    case 'skipTurn':
      (state.skipTurns ??= {})[p.id] = ((state.skipTurns ?? {})[p.id] ?? 0) + 1;
      state.extraRoll = false; // çift atmış olsa da tur biter
      return true;
    case 'swap': {
      const options = activePlayers(state)
        .filter((o) => o.id !== p.id && !o.inJail && o.position !== p.position)
        .map((o) => o.id);
      if (options.length === 0) {
        log(state, 'Yer değiştirecek uygun oyuncu yok.');
        return true;
      }
      state.pendingChoice = { kind: 'swap', playerId: p.id, options };
      state.phase = 'choose';
      return false;
    }
    case 'takeFromRichest': {
      const rich = richestOther(state, p);
      if (!rich) return true;
      return charge(state, rich.id, p.id, e.amount, `${title} kartı`);
    }
    case 'payPoorest': {
      const poor = poorestOther(state, p);
      if (!poor) return true;
      return charge(state, p.id, poor.id, e.amount, `${title} kartı`);
    }
    case 'freeHouse': {
      const options = freeHouseOptions(state, p);
      if (options.length === 0) {
        log(state, `${p.name} için bedava ev yapılabilecek arsa yok.`);
        return true;
      }
      state.pendingChoice = { kind: 'freeHouse', playerId: p.id, options };
      state.phase = 'choose';
      return false;
    }
    case 'perProperty': {
      const n = Object.values(state.properties).filter((x) => x.ownerId === p.id).length;
      if (n === 0) return true;
      p.cash += n * e.amount;
      appendLog(state, ` (${n} arsa × ${e.amount} = ${n * e.amount} aldı)`);
      return true;
    }
    case 'collectEach': {
      let owing = false;
      for (const o of activePlayers(state)) {
        if (o.id === p.id) continue;
        if (!charge(state, o.id, p.id, e.amount, `${title} kartı`)) owing = true;
      }
      return !owing;
    }
  }
}

function richestOther(state: GameState, p: Player): Player | undefined {
  return activePlayers(state)
    .filter((o) => o.id !== p.id)
    .reduce<Player | undefined>((best, o) => (!best || o.cash > best.cash ? o : best), undefined);
}

function poorestOther(state: GameState, p: Player): Player | undefined {
  return activePlayers(state)
    .filter((o) => o.id !== p.id)
    .reduce<Player | undefined>((best, o) => (!best || o.cash < best.cash ? o : best), undefined);
}

/** Bedava ev kartı: ev kurallarına uyan (grup tam, ipoteksiz, dengeli, otel yok) arsalar. */
function freeHouseOptions(state: GameState, p: Player): number[] {
  const out: number[] = [];
  for (const prop of Object.values(state.properties)) {
    const sq = BOARD[prop.squareId]!;
    if (prop.ownerId !== p.id || sq.kind !== 'property' || prop.houses >= 5) continue;
    if (!ownsFullGroup(state, p.id, sq.group)) continue;
    const group = GROUP_SQUARES[sq.group];
    if (group.some((id) => state.properties[id]!.mortgaged)) continue;
    if (prop.houses > Math.min(...group.map((id) => state.properties[id]!.houses))) continue;
    out.push(prop.squareId);
  }
  return out;
}

/** Kartın istediği seçimi uygular (yer değiştirme ya da bedava ev). */
function choose(state: GameState, playerId: string, targetId?: string, squareId?: number): string | null {
  const c = state.pendingChoice;
  if (state.phase !== 'choose' || !c) return 'Seçim beklenmiyor';
  if (c.playerId !== playerId) return 'Seçim senin değil';
  const p = player(state, playerId);
  if (c.kind === 'swap') {
    if (!targetId || !c.options.includes(targetId)) return 'Bu oyuncu seçilemez';
    const o = player(state, targetId);
    recordMove(state, p, p.position, o.position, 'jump');
    recordMove(state, o, o.position, p.position, 'jump');
    [p.position, o.position] = [o.position, p.position];
    log(state, `${p.name} ile ${o.name} yer değiştirdi.`);
  } else {
    if (squareId === undefined || !c.options.includes(squareId)) return 'Bu arsaya ev yapılamaz';
    const prop = state.properties[squareId]!;
    prop.houses += 1;
    log(state, `${p.name}, ${BOARD[squareId]!.name} arsasına bedava ${prop.houses === 5 ? 'otel' : 'ev'} yaptı.`);
  }
  state.pendingChoice = null;
  afterResolve(state);
  return null;
}

/** Kullanılan ya da bankaya dönen Hapisten Çık kartını desteye geri koyar. */
function returnJailCard(state: GameState) {
  const deck: DeckName = state.jailCardOut.chance ? 'chance' : 'chest';
  state.jailCardOut[deck] = false;
  const idx = CARDS[deck].findIndex((c) => c.effect.k === 'jailcard');
  state.decks[deck].push(idx);
}

function groupOf(squareId: number): number[] | null {
  const sq = BOARD[squareId];
  return sq && sq.kind === 'property' ? GROUP_SQUARES[sq.group] : null;
}

// ----------------------------------------------------------------- işleyiciler

/** Hata mesajı döner, başarıda null. Başarıda state yerinde değiştirilmiştir. */
function handle(state: GameState, a: Action): string | null {
  if (state.phase === 'finished') return 'Oyun bitti';
  switch (a.type) {
    case 'start-roll':
      return startRoll(state, a.playerId, a.dice);
    case 'roll':
      return roll(state, a.playerId, a.dice);
    case 'buy':
      return buy(state, a.playerId);
    case 'decline':
      return decline(state, a.playerId);
    case 'bid':
      return bid(state, a.playerId, a.amount);
    case 'choose':
      return choose(state, a.playerId, a.targetId, a.squareId);
    case 'auto-play':
      return autoPlay(state, a.dice, a.reason ?? 'timeout');
    case 'skip-turn':
      return skipTurn(state, a.reason ?? 'offline');
    case 'kick':
      return kick(state, a.targetId);
    case 'auction-start':
      return auctionStart(state, a.playerId, a.squareId, a.startBid);
    case 'auction-end':
      return auctionEnd(state);
    case 'jail-pay':
      return jailPay(state, a.playerId);
    case 'jail-card':
      return jailCard(state, a.playerId);
    case 'jail-roll':
      return jailRoll(state, a.playerId, a.dice);
    case 'build-house':
      return buildHouse(state, a.playerId, a.squareId);
    case 'sell-house':
      return sellHouse(state, a.playerId, a.squareId);
    case 'mortgage':
      return setMortgage(state, a.playerId, a.squareId, true);
    case 'unmortgage':
      return setMortgage(state, a.playerId, a.squareId, false);
    case 'pay-debt':
      return payDebt(state, a.playerId);
    case 'declare-bankruptcy':
      return declareBankruptcy(state, a.playerId);
    case 'end-turn':
      return endTurn(state, a.playerId);
    case 'trade-propose':
      return tradePropose(state, a);
    case 'trade-accept':
      return tradeAccept(state, a.playerId, a.tradeId);
    case 'trade-reject':
      return tradeReject(state, a.playerId, 'reject', a.tradeId);
    case 'trade-cancel':
      return tradeReject(state, a.playerId, 'cancel', a.tradeId);
    case 'auto-bankrupt':
      return autoBankrupt(state, a.playerId);
    default:
      return 'Bilinmeyen komut';
  }
}

function requireTurn(state: GameState, playerId: string, phase: GameState['phase']): string | null {
  if (state.phase !== phase) return 'Şu an bu komut geçerli değil';
  if (state.currentPlayerId !== playerId) return 'Sıra sende değil';
  return null;
}

function startRoll(state: GameState, playerId: string, dice: [number, number]): string | null {
  if (state.phase !== 'start-roll') return 'Sıra belirleme bitti';
  if (!validDice(dice)) return 'Geçersiz zar';
  const gi = state.startGroups.findIndex((g) => g.length > 1);
  if (gi < 0) return 'Sıra zaten belirlendi';
  const group = state.startGroups[gi]!;
  if (!group.includes(playerId)) return 'Bu turda zar atman gerekmiyor';
  if (state.startRolls[playerId] !== undefined) return 'Zaten attın';

  const total = dice[0] + dice[1];
  state.startRolls[playerId] = total;
  state.dice = dice;
  state.rollSeq = (state.rollSeq ?? 0) + 1;
  state.lastRollBy = playerId;
  log(state, `${player(state, playerId).name} sıra zarı: ${total}`);

  if (!group.every((id) => state.startRolls[id] !== undefined)) return null;

  // Grubu toplamlara göre böl: yüksek olan öne, eşit olanlar yeni grup (tekrar atacak)
  const byTotal = new Map<number, string[]>();
  for (const id of group) {
    const t = state.startRolls[id]!;
    byTotal.set(t, [...(byTotal.get(t) ?? []), id]);
  }
  const subgroups = [...byTotal.keys()].sort((x, y) => y - x).map((t) => byTotal.get(t)!);
  state.startGroups.splice(gi, 1, ...subgroups);
  state.startRolls = {};

  if (state.startGroups.every((g) => g.length === 1)) {
    const order = state.startGroups.flat();
    state.players = order.map((id) => player(state, id));
    state.currentPlayerId = order[0]!;
    state.phase = 'roll';
    log(state, `Sıra belirlendi: ${state.players.map((p) => p.name).join(', ')}.`);
  } else {
    const tied = state.startGroups.find((g) => g.length > 1)!;
    log(state, `Eşitlik var, ${tied.map((id) => player(state, id).name).join(', ')} tekrar atsın.`);
  }
  return null;
}

function roll(state: GameState, playerId: string, dice: [number, number]): string | null {
  const err = requireTurn(state, playerId, 'roll');
  if (err) return err;
  if (!validDice(dice)) return 'Geçersiz zar';
  const p = current(state);
  if (p.inJail) return 'Hapistesin';

  state.dice = dice;
  state.rollSeq = (state.rollSeq ?? 0) + 1;
  state.lastRollBy = state.currentPlayerId;
  const isDouble = dice[0] === dice[1];
  state.doublesCount = isDouble ? state.doublesCount + 1 : 0;
  if (isDouble) st(state, p.id).doubles += 1;
  log(state, `${p.name} zar attı: ${dice[0]} + ${dice[1]}${isDouble ? ' (çift)' : ''}`);

  if (isDouble && state.doublesCount >= 3) {
    sendToJail(state, p, 'üst üste üçüncü çift');
    state.phase = 'end-turn';
    return null;
  }
  state.extraRoll = isDouble;
  moveBy(state, p, dice[0] + dice[1]);
  return null;
}

function buy(state: GameState, playerId: string): string | null {
  const err = requireTurn(state, playerId, 'decision');
  if (err) return err;
  const p = current(state);
  const sq = ownable(p.position);
  if (!sq) return 'Burada satın alınacak bir şey yok';
  if (p.cash < sq.price) return 'Paran yetmiyor';
  p.cash -= sq.price;
  state.properties[sq.id]!.ownerId = p.id;
  st(state, p.id).bought += 1;
  log(state, `${p.name}, ${sq.name} arsasını ${sq.price} karşılığında aldı.`);
  afterResolve(state);
  return null;
}

function decline(state: GameState, playerId: string): string | null {
  const err = requireTurn(state, playerId, 'decision');
  if (err) return err;
  const p = current(state);
  const sq = ownable(p.position);
  if (!sq) return 'Burada satın alınacak bir şey yok';
  if (!state.settings.autoAuction) {
    log(state, `${p.name} ${sq.name} arsasını almadı.`);
    afterResolve(state);
    return null;
  }
  state.auction = {
    squareId: sq.id,
    sellerId: null,
    startBid: Math.floor(sq.price / 2),
    highBid: 0,
    highBidderId: null,
    bids: [],
  };
  state.phase = 'auction';
  log(state, `${sq.name} açık artırmaya çıktı, açılış ${state.auction.startBid}.`);
  return null;
}

function bid(state: GameState, playerId: string, amount: number): string | null {
  if (state.phase !== 'auction' || !state.auction) return 'Açık artırma yok';
  const auc = state.auction;
  const p = player(state, playerId);
  if (p.bankrupt) return 'İflas ettin';
  if (auc.sellerId === playerId) return 'Kendi arsana teklif veremezsin';
  if (!Number.isInteger(amount)) return 'Teklif tam sayı olmalı';
  const min = auc.highBidderId === null ? auc.startBid : auc.highBid + 1;
  if (amount < min) return `En az ${min} teklif vermelisin`;
  if (amount > p.cash) return 'Teklif paranı aşıyor';
  auc.highBid = amount;
  auc.highBidderId = playerId;
  (auc.bids ??= []).push({ playerId, amount });
  if (auc.bids.length > 30) auc.bids.shift();
  return null;
}

function auctionEnd(state: GameState): string | null {
  if (state.phase !== 'auction' || !state.auction) return 'Açık artırma yok';
  const auc = state.auction;
  const sq = ownable(auc.squareId)!;
  if (auc.highBidderId) {
    const winner = player(state, auc.highBidderId);
    winner.cash -= auc.highBid;
    if (auc.sellerId) player(state, auc.sellerId).cash += auc.highBid;
    transferSquare(state, sq.id, winner.id);
    st(state, winner.id).bought += 1;
    log(state, `${winner.name}, ${sq.name} arsasını ${auc.highBid} karşılığında kazandı.`);
  } else {
    log(state, `${sq.name} için kimse teklif vermedi.`);
  }
  state.auction = null;
  if (auc.resumePhase) state.phase = auc.resumePhase;
  else afterResolve(state);
  return null;
}

/** Sıradaki oyuncu bağlantısı koptuğu için beklenmeden sırasını geçirir (sunucu çağırır). */
function skipTurn(state: GameState, reason: 'offline' | 'timeout'): string | null {
  const p = current(state);
  const why = reason === 'timeout' ? 'süresi dolduğu' : 'bağlantısı koptuğu';
  switch (state.phase) {
    case 'roll':
    case 'jail':
    case 'end-turn':
      log(state, `${p.name} ${why} için sırası geçti.`);
      nextTurn(state);
      return null;
    case 'decision': {
      log(state, `${p.name} ${why} için arsayı almadı.`);
      const err = decline(state, p.id);
      if (err) return err;
      // Süre dolduysa tur da biter (açık artırma çıkarsa o bitince geçer)
      const ph = state.phase as GameState['phase'];
      if (ph === 'end-turn' || ph === 'roll') nextTurn(state);
      return null;
    }
    case 'choose':
      state.pendingChoice = null;
      log(state, `${p.name} ${why} için kart seçimi atlandı.`);
      afterResolve(state);
      const ph2 = state.phase as GameState['phase'];
      if (reason === 'timeout' && (ph2 === 'end-turn' || ph2 === 'roll')) nextTurn(state);
      return null;
    case 'debt':
      // Borçlar para 0'ın üstüne çıkınca kendiliğinden kapanır; süre dolsa da beklenir
      return 'Borç ödenemiyor';
    default:
      return 'Bu fazda sıra geçirilemez';
  }
}

/**
 * Süresi dolan oyuncu adına oynar: zar atmadıysa atar ve ilerler, boş arsayı almaz,
 * borca düşerse önce arsa ipotek eder, sonra ev satar; yine eksi kalırsa iflas eder. Sonra sıra geçer.
 */
function autoPlay(state: GameState, dice: [number, number], reason: 'offline' | 'timeout'): string | null {
  const p = current(state);
  const startTurn = state.turnNo ?? 0;
  const why = reason === 'timeout' ? 'süresi doldu' : 'bağlantısı koptu';
  if (state.phase === 'roll') {
    log(state, `${p.name}: ${why}, zar otomatik atıldı.`);
    const err = roll(state, p.id, dice);
    if (err) return err;
  } else if (state.phase === 'jail') {
    log(state, `${p.name}: ${why}, zar otomatik atıldı.`);
    const err = jailRoll(state, p.id, dice);
    if (err) return err;
  } else if (!['decision', 'choose', 'debt', 'end-turn'].includes(state.phase)) {
    return 'Bu fazda otomatik oynanamaz';
  }
  // Tur bitene kadar kararları otomatik ver (açık artırma çıkarsa o bitince devam edilir)
  for (let i = 0; i < 12; i++) {
    if ((state.turnNo ?? 0) !== startTurn || p.bankrupt) return null;
    switch (state.phase) {
      case 'decision':
        decline(state, p.id);
        continue;
      case 'choose':
        if (state.pendingChoice) {
          const c = state.pendingChoice;
          choose(state, c.playerId, c.kind === 'swap' ? String(c.options[0]) : undefined, c.kind === 'freeHouse' ? Number(c.options[0]) : undefined);
        }
        continue;
      case 'debt':
        for (const d of [...state.debts]) autoLiquidate(state, player(state, d.debtorId));
        settleDebts(state);
        if (state.phase === 'debt') {
          for (const d of [...state.debts]) {
            const dp = player(state, d.debtorId);
            if (!dp.bankrupt && dp.cash < 0) declareBankruptcy(state, dp.id);
          }
        }
        continue;
      case 'roll':
      case 'end-turn':
        nextTurn(state);
        return null;
      default:
        return null; // açık artırma, oyun sonu
    }
  }
  return null;
}

/** Para eksideyken: önce yapısız gruptaki arsaları ipotek et, sonra evleri dengeli sat. */
function autoLiquidate(state: GameState, p: Player) {
  for (let guard = 0; guard < 200 && p.cash < 0; guard++) {
    const mine = Object.values(state.properties).filter((x) => x.ownerId === p.id);
    const toMortgage = mine.find((x) => !x.mortgaged && !(groupOf(x.squareId) ?? [x.squareId]).some((g) => state.properties[g]!.houses > 0));
    if (toMortgage) {
      setMortgage(state, p.id, toMortgage.squareId, true);
      continue;
    }
    const withHouses = mine.filter((x) => x.houses > 0).sort((a, b) => b.houses - a.houses)[0];
    if (withHouses) {
      sellHouse(state, p.id, withHouses.squareId);
      continue;
    }
    break;
  }
}

/** Oda sahibinin attığı oyuncu: borcu varsa iflas kuralıyla, yoksa her şeyi bankaya vererek elenir. */
function kick(state: GameState, targetId: string): string | null {
  if (['lobby', 'start-roll', 'finished'].includes(state.phase)) return 'Şu an oyuncu atılamaz';
  if (state.phase === 'auction') return 'Açık artırma bitince atabilirsin';
  const p = player(state, targetId);
  if (p.bankrupt) return 'Oyuncu zaten elenmiş';
  return declareBankruptcy(state, targetId, true);
}

/** Oyuncu kendi arsasını açık artırmaya çıkarır (kendi turunda). */
function auctionStart(state: GameState, playerId: string, squareId: number, startBid?: number): string | null {
  if (state.currentPlayerId !== playerId) return 'Sıra sende değil';
  if (state.phase !== 'roll' && state.phase !== 'jail' && state.phase !== 'end-turn') {
    return 'Şu an açık artırma başlatılamaz';
  }
  const sq = ownable(squareId);
  const prop = state.properties[squareId];
  if (!sq || !prop || prop.ownerId !== playerId) return 'Bu arsa senin değil';
  const group = groupOf(squareId) ?? [squareId];
  if (group.some((g) => (state.properties[g]?.houses ?? 0) > 0)) {
    return 'Grupta ev/otel var, önce satmalısın';
  }
  if (state.trade) return 'Bekleyen bir takas var';
  if (startBid !== undefined && (!Number.isInteger(startBid) || startBid < 1)) return 'Açılış fiyatı en az 1 olmalı';
  if (activePlayers(state).length < 2) return 'Teklif verecek oyuncu yok';
  state.auction = {
    squareId,
    sellerId: playerId,
    startBid: startBid ?? Math.floor(sq.price / 2),
    highBid: 0,
    highBidderId: null,
    bids: [],
    resumePhase: state.phase,
  };
  state.phase = 'auction';
  log(state, `${player(state, playerId).name} ${sq.name} arsasını açık artırmaya çıkardı, açılış ${state.auction.startBid}.`);
  return null;
}

function jailPay(state: GameState, playerId: string): string | null {
  const err = requireTurn(state, playerId, 'jail');
  if (err) return err;
  const p = current(state);
  if (p.cash < state.settings.jailFine) return 'Cezayı ödemeye paran yetmiyor';
  p.cash -= state.settings.jailFine;
  p.inJail = false;
  p.jailTurns = 0;
  state.phase = 'roll';
  log(state, `${p.name} ${state.settings.jailFine} ödeyip hapisten çıktı.`);
  return null;
}

function jailCard(state: GameState, playerId: string): string | null {
  const err = requireTurn(state, playerId, 'jail');
  if (err) return err;
  const p = current(state);
  if (p.jailCards < 1) return 'Hapisten Çık kartın yok';
  p.jailCards -= 1;
  returnJailCard(state);
  p.inJail = false;
  p.jailTurns = 0;
  state.phase = 'roll';
  log(state, `${p.name} Hapisten Çık kartını kullandı.`);
  return null;
}

function jailRoll(state: GameState, playerId: string, dice: [number, number]): string | null {
  const err = requireTurn(state, playerId, 'jail');
  if (err) return err;
  if (!validDice(dice)) return 'Geçersiz zar';
  const p = current(state);
  state.dice = dice;
  state.rollSeq = (state.rollSeq ?? 0) + 1;
  state.lastRollBy = state.currentPlayerId;
  const sum = dice[0] + dice[1];
  log(state, `${p.name} hapiste zar attı: ${dice[0]} + ${dice[1]}`);

  if (dice[0] === dice[1]) {
    p.inJail = false;
    p.jailTurns = 0;
    state.extraRoll = false; // çiftle çıkınca ek zar yok
    appendLog(state, ', çift geldi ve hapisten çıktı');
    moveBy(state, p, sum);
    return null;
  }

  p.jailTurns += 1;
  if (p.jailTurns < 3) {
    appendLog(state, `, çıkamadı (${p.jailTurns}/3).`);
    state.phase = 'end-turn';
    return null;
  }

  // Üçüncü başarısız deneme: cezayı öde, son zar kadar ilerle
  state.pendingMove = sum;
  if (charge(state, p.id, null, state.settings.jailFine, 'hapis cezası')) {
    p.inJail = false;
    p.jailTurns = 0;
    state.pendingMove = null;
    state.extraRoll = false;
    moveBy(state, p, sum);
  }
  return null;
}

function buildHouse(state: GameState, playerId: string, squareId: number): string | null {
  if (!['roll', 'end-turn', 'jail'].includes(state.phase)) return 'Şu an ev yapılamaz';
  if (state.currentPlayerId !== playerId) return 'Sadece kendi sırandan ev yapabilirsin';
  const sq = BOARD[squareId];
  if (!sq || sq.kind !== 'property') return 'Bu karede ev yapılamaz';
  const prop = state.properties[squareId]!;
  if (prop.ownerId !== playerId) return 'Bu arsa senin değil';
  if (!ownsFullGroup(state, playerId, sq.group)) return 'Renk grubunun tamamı sende olmalı';
  const group = GROUP_SQUARES[sq.group];
  if (group.some((id) => state.properties[id]!.mortgaged)) return 'Gruptaki bir arsa ipotekli';
  if (prop.houses >= 5) return 'Bu arsada zaten otel var';
  const minHouses = Math.min(...group.map((id) => state.properties[id]!.houses));
  if (prop.houses > minHouses) return 'Evler dengeli yapılmalı';
  if (state.builtThisTurn.includes(squareId)) return 'Bir arsaya tur başına en fazla 1 ev';
  const p = player(state, playerId);
  if (p.cash < sq.houseCost) return 'Paran yetmiyor';

  p.cash -= sq.houseCost;
  prop.houses += 1;
  state.builtThisTurn.push(squareId);
  logGroup(state, `${p.id}:build`, `${p.name} yapı kurdu: `, `${sq.name} (${prop.houses === 5 ? 'otel' : `${prop.houses}. ev`})`);
  return null;
}

function sellHouse(state: GameState, playerId: string, squareId: number): string | null {
  if (['lobby', 'start-roll', 'auction'].includes(state.phase)) return 'Şu an satış yapılamaz';
  const sq = BOARD[squareId];
  if (!sq || sq.kind !== 'property') return 'Bu karede ev yok';
  const prop = state.properties[squareId]!;
  if (prop.ownerId !== playerId) return 'Bu arsa senin değil';
  if (prop.houses < 1) return 'Satılacak yapı yok';
  const group = GROUP_SQUARES[sq.group];
  const maxHouses = Math.max(...group.map((id) => state.properties[id]!.houses));
  if (prop.houses < maxHouses) return 'Yapılar dengeli sökülmeli';
  const p = player(state, playerId);
  const was = prop.houses;
  prop.houses -= 1;
  p.cash += Math.floor(sq.houseCost / 2);
  logGroup(state, `${p.id}:sell`, `${p.name} yapı sattı: `, `${sq.name} (${was === 5 ? 'otel' : 'ev'})`);
  return null;
}

function setMortgage(
  state: GameState,
  playerId: string,
  squareId: number,
  mortgage: boolean,
): string | null {
  if (['lobby', 'start-roll', 'auction'].includes(state.phase)) return 'Şu an ipotek yapılamaz';
  const sq = ownable(squareId);
  if (!sq) return 'Bu kare ipotek edilemez';
  const prop = state.properties[squareId]!;
  if (prop.ownerId !== playerId) return 'Bu arsa senin değil';
  const p = player(state, playerId);
  const value = mortgageValue(sq);

  if (mortgage) {
    if (prop.mortgaged) return 'Zaten ipotekli';
    const group = groupOf(squareId);
    if (group && group.some((id) => state.properties[id]!.houses > 0)) {
      return 'Önce gruptaki ev ve otelleri sat';
    }
    prop.mortgaged = true;
    p.cash += value;
    logGroup(state, `${p.id}:mortgage`, `${p.name} ipotek etti: `, `${sq.name} (+${value})`);
    return null;
  }

  if (!prop.mortgaged) return 'Zaten ipoteksiz';
  // Kayan nokta hatasına karşı yuvarla (50 * 1.1 = 55.00000000000001)
  const cost = Math.ceil(Math.round(value * (1 + state.settings.mortgageInterest) * 1e6) / 1e6);
  if (p.cash < cost) return 'Paran yetmiyor';
  p.cash -= cost;
  prop.mortgaged = false;
  logGroup(state, `${p.id}:unmortgage`, `${p.name} ipotek kaldırdı: `, `${sq.name} (−${cost})`);
  return null;
}

/** Eski "borcu öde" komutu: artık borç para 0'ın üstüne çıkınca kendiliğinden kapanır. */
function payDebt(state: GameState, playerId: string): string | null {
  const debt = debtOf(state, playerId);
  if (state.phase !== 'debt' || !debt) return 'Borcun yok';
  if (player(state, playerId).cash < 0) return 'Paran hâlâ eksi: ev sat, ipotek et ya da takas yap';
  settleDebts(state);
  return null;
}

/** Parası tekrar 0 veya üstüne çıkan borçluların kalan borcunu alacaklıya öder. */
function settleDebts(state: GameState) {
  if (state.phase !== 'debt') return;
  for (const d of [...state.debts]) {
    const p = player(state, d.debtorId);
    if (p.bankrupt || p.cash < 0) continue;
    payCreditors(state, d, d.amount);
    state.debts = state.debts.filter((x) => x !== d);
    log(state, `${p.name} borcunu kapattı (${creditorLabel(state, d)}: ${d.amount}, ${d.reason}).`);
    if (state.debts.length === 0) debtCleared(state, p);
  }
}

/** Satacak bir şeyi kalmadı mı? (ev yok, ipoteksiz arsa yok) */
export function nothingToSell(state: GameState, playerId: string): boolean {
  return !Object.values(state.properties).some((x) => x.ownerId === playerId && (x.houses > 0 || !x.mortgaged));
}

/** Sunucu çağırır: parası eksi ve satacak bir şeyi kalmayan borçlu iflas eder. */
function autoBankrupt(state: GameState, playerId: string): string | null {
  const p = player(state, playerId);
  if (state.phase !== 'debt' || !debtOf(state, playerId)) return 'Borç yok';
  if (p.cash >= 0 || !nothingToSell(state, playerId)) return 'Hâlâ satacak bir şeyi var';
  log(state, `${p.name} satacak bir şeyi kalmadı, para hâlâ eksi.`);
  return declareBankruptcy(state, playerId);
}

/** Borç kime: oyuncu adı, "banka" ya da "herkes". */
function creditorLabel(state: GameState, debt: GameState['debts'][number]): string {
  if (debt.splitAmong?.length) return 'herkes';
  return debt.creditorId ? player(state, debt.creditorId).name : 'banka';
}

/** Alacaklıya (ya da bölüşülen oyunculara) parayı verir; banka ise para yok olur. */
function payCreditors(state: GameState, debt: GameState['debts'][number], amount: number) {
  if (debt.reason.endsWith('kirası') && debt.creditorId) {
    st(state, debt.debtorId).rentPaid += amount;
    st(state, debt.creditorId).rentReceived += amount;
  }
  if (debt.splitAmong?.length) {
    const share = Math.floor(amount / debt.splitAmong.length);
    for (const id of debt.splitAmong) player(state, id).cash += share;
  } else if (debt.creditorId) {
    player(state, debt.creditorId).cash += amount;
  }
}

/** Bir borç kapandıktan sonra: hâlâ borç varsa bekle, yoksa oyunu sürdür. */
function debtCleared(state: GameState, p: Player) {
  if (state.debts.length > 0) return;
  if (state.pendingMove !== null) {
    const cur = current(state);
    const steps = state.pendingMove;
    state.pendingMove = null;
    cur.inJail = false;
    cur.jailTurns = 0;
    state.extraRoll = false;
    moveBy(state, cur, steps);
  } else {
    afterResolve(state);
  }
  void p;
}

/** Evleri yarı fiyata satar, tüm arsaları ipotek eder. Oyuncunun parası artar. */
function liquidate(state: GameState, p: Player) {
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== p.id) continue;
    const sq = BOARD[prop.squareId]!;
    if (sq.kind === 'property' && prop.houses > 0) {
      p.cash += prop.houses * Math.floor(sq.houseCost / 2);
      prop.houses = 0;
    }
    if (!prop.mortgaged) {
      prop.mortgaged = true;
      p.cash += mortgageValue(sq as OwnableSquare);
    }
  }
}

/** Her şeyi paraya çevirince borç ödenir mi? */
function liquidationValue(state: GameState, p: Player): number {
  let total = p.cash;
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== p.id) continue;
    const sq = BOARD[prop.squareId]!;
    if (sq.kind === 'property') total += prop.houses * Math.floor(sq.houseCost / 2);
    if (!prop.mortgaged) total += mortgageValue(sq as OwnableSquare);
  }
  return total;
}

/** Borcu olmayan oyuncunun gönüllü iflası: her şey (para, arsa, bina, kart) bankaya gider. */
function resign(state: GameState, playerId: string, kicked = false): string | null {
  if (['lobby', 'start-roll', 'finished'].includes(state.phase)) return 'Şu an iflas edilemez';
  if (state.phase === 'auction') return 'Açık artırma bitince iflas edebilirsin';
  const p = player(state, playerId);
  if (p.bankrupt) return 'Zaten iflas ettin';
  for (const prop of Object.values(state.properties)) {
    if (prop.ownerId !== p.id) continue;
    prop.ownerId = null;
    prop.houses = 0;
    prop.mortgaged = false;
  }
  for (let i = 0; i < p.jailCards; i++) returnJailCard(state);
  p.jailCards = 0;
  p.cash = 0;
  p.bankrupt = true;
  (state.eliminated ??= []).push(p.id);
  p.inJail = false;
  state.capitulations = state.capitulations.filter((c) => c.holderId !== p.id && c.grantorId !== p.id);
  voidTradesOf(state, p.id);
  state.debts = state.debts.filter((d) => d.creditorId !== p.id);
  log(state, kicked ? `${p.name} odadan atıldı, her şeyi bankaya gitti.` : `${p.name} iflas etmeyi seçti, her şeyi bankaya gitti.`);
  if (checkWinner(state)) return null;
  if (p.id === state.currentPlayerId) {
    state.pendingMove = null;
    state.extraRoll = false;
    state.debts = [];
    nextTurn(state);
  } else if (state.phase === 'debt' && state.debts.length === 0) {
    debtCleared(state, p);
  }
  return null;
}

/**
 * İflas, oyuncu isteyince çalışır (oyuncu önce kendi satıp takas yapabilir).
 * - Her şey paraya çevrilince borç ödenebiliyorsa: borç ödenir, artan para bankaya gider, arsalar sahipsiz kalır.
 * - Ödenemiyorsa: tüm para ve (ipotekli) arsalar alacaklıya geçer. Banka ya da bölüşülen borçta arsalar bankaya döner.
 */
function declareBankruptcy(state: GameState, playerId: string, kicked = false): string | null {
  const debt = debtOf(state, playerId);
  if (!debt) return resign(state, playerId, kicked);
  if (state.phase !== 'debt') return 'İflas edecek bir borç yok';
  const p = player(state, playerId);
  const creditor = debt.creditorId && !debt.splitAmong?.length ? player(state, debt.creditorId) : null;
  // Para zaten borç kadar eksiye düşmüş durumda: her şey satılınca 0'a çıkıyorsa borç ödenebilir
  const canPay = liquidationValue(state, p) >= 0;

  liquidate(state, p);
  if (canPay) {
    payCreditors(state, debt, debt.amount);
    log(state, `${p.name} varlıklarını satıp borcunu ödedi, ${p.cash} artan para bankaya gitti.`);
    p.cash = 0;
    for (const prop of Object.values(state.properties)) {
      if (prop.ownerId !== p.id) continue;
      prop.ownerId = null;
      prop.mortgaged = false;
    }
    for (let i = 0; i < p.jailCards; i++) returnJailCard(state);
  } else {
    for (const prop of Object.values(state.properties)) {
      if (prop.ownerId !== p.id) continue;
      if (creditor) prop.ownerId = creditor.id;
      else {
        prop.ownerId = null;
        prop.mortgaged = false;
      }
    }
    // Eksi bakiyedeki kısım kimseye gitmez; elde kalan pozitif para varsa alacaklıya
    const left = Math.max(0, p.cash);
    if (debt.splitAmong?.length) {
      payCreditors(state, debt, left);
      for (let i = 0; i < p.jailCards; i++) returnJailCard(state);
    } else if (creditor) {
      creditor.cash += left;
      creditor.jailCards += p.jailCards;
    } else {
      for (let i = 0; i < p.jailCards; i++) returnJailCard(state);
    }
    p.cash = 0;
  }
  p.jailCards = 0;
  p.bankrupt = true;
  (state.eliminated ??= []).push(p.id);
  p.inJail = false;
  state.capitulations = state.capitulations.filter((c) => c.holderId !== p.id && c.grantorId !== p.id);
  voidTradesOf(state, p.id);
  // Alacaklısı iflas eden oyuncunun diğer borçları da düşer
  state.debts = state.debts.filter((d) => d !== debt && d.creditorId !== p.id);
  log(state, kicked ? `${p.name} odadan atıldı ve iflas etti.` : `${p.name} iflas etti.`);

  if (checkWinner(state)) return null;
  if (p.id === state.currentPlayerId) {
    state.pendingMove = null;
    state.extraRoll = false;
    state.debts = [];
    nextTurn(state);
  } else if (state.debts.length === 0) {
    debtCleared(state, p);
  }
  return null;
}

function endTurn(state: GameState, playerId: string): string | null {
  const err = requireTurn(state, playerId, 'end-turn');
  if (err) return err;
  nextTurn(state);
  return null;
}


// ------------------------------------------------------- takas ve kapitülasyon

function scopeCovers(scope: CapScope, sqId: number): boolean {
  const sq = BOARD[sqId]!;
  switch (scope.type) {
    case 'all':
      return true;
    case 'square':
      return scope.squareId === sqId;
    case 'group':
      return sq.kind === 'property' && sq.group === scope.group;
  }
}

/** Kiracının elindeki en yüksek indirimi uygular, bir geçiş hakkı harcar. */
function applyCapitulation(state: GameState, tenant: Player, owner: Player, sqId: number, rent: number): number {
  if (rent <= 0) return rent;
  let best: Capitulation | null = null;
  for (const c of state.capitulations) {
    if (c.holderId !== tenant.id || c.grantorId !== owner.id) continue;
    if (!scopeCovers(c.scope, sqId)) continue;
    if (!best || c.discountPct > best.discountPct) best = c;
  }
  if (!best) return rent;
  const discounted = Math.round((rent * (100 - best.discountPct)) / 100);
  if (best.usesLeft !== null) {
    best.usesLeft -= 1;
    if (best.usesLeft <= 0) state.capitulations = state.capitulations.filter((c) => c.id !== best!.id);
  }
  log(state, `Kapitülasyon: %${best.discountPct} indirim, kira ${rent} → ${discounted}.`);
  return discounted;
}

const debtOf = (state: GameState, playerId: string) => state.debts.find((d) => d.debtorId === playerId);

/** Borç açar ve faza geçer. Borçlu olmayanların bekleyen teklifi düşer. */
function openDebt(state: GameState, debt: GameState['debts'][number]) {
  state.debts.push(debt);
  state.phase = 'debt';
  const p = player(state, debt.debtorId);
  // Parası yetiyorsa ayrı satır yok: ödeyince "ödedi" satırı yazılır
  log(state, `${p.name} → ${creditorLabel(state, debt)}: parası yetmedi, ${debt.amount} eksiye düştü (${debt.reason}).`);
}

const emptyBundle = (b: TradeBundle) =>
  b.cash === 0 && b.squares.length === 0 && b.jailCards === 0 && b.grants.length === 0;

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

/** Bir tarafın verdikleri geçerli mi? Hata mesajı ya da null. */
function checkBundle(state: GameState, giver: Player, b: TradeBundle): string | null {
  if (!isInt(b.cash) || b.cash < 0) return 'Geçersiz para miktarı';
  if (b.cash > 0 && b.cash > giver.cash) return `${giver.name} bu kadar paraya sahip değil`;
  if (!isInt(b.jailCards) || b.jailCards < 0 || b.jailCards > giver.jailCards) {
    return `${giver.name} bu kadar Hapisten Çık kartına sahip değil`;
  }
  if (new Set(b.squares).size !== b.squares.length) return 'Aynı arsa iki kez eklenmiş';
  for (const id of b.squares) {
    const prop = state.properties[id];
    if (!prop || prop.ownerId !== giver.id) return `${BOARD[id]?.name ?? id} ${giver.name} oyuncusunun değil`;
    const group = groupOf(id) ?? [id];
    if (group.some((g) => (state.properties[g]?.houses ?? 0) > 0)) {
      return `${BOARD[id]!.name} grubunda ev/otel var, önce satılmalı`;
    }
  }
  if (b.grants.length > 8) return 'Çok fazla kapitülasyon';
  for (const g of b.grants) {
    if (!isInt(g.discountPct) || g.discountPct < 1 || g.discountPct > 100) return 'İndirim %1-%100 olmalı';
    if (g.uses !== null && (!isInt(g.uses) || g.uses < 1 || g.uses > 99)) return 'Geçiş sayısı 1-99 olmalı';
    const sc = g.scope;
    if (sc.type === 'square') {
      const prop = state.properties[sc.squareId];
      if (!prop || prop.ownerId !== giver.id) return 'Kapitülasyon sadece kendi arsan için verilebilir';
      if (b.squares.includes(sc.squareId)) return 'Devredilen arsa için kapitülasyon verilemez';
    } else if (sc.type === 'group') {
      const ids = GROUP_SQUARES[sc.group];
      if (!ids) return 'Geçersiz renk grubu';
      if (!ids.some((id) => state.properties[id]?.ownerId === giver.id && !b.squares.includes(id))) {
        return 'Bu gruptan arsan yok';
      }
    } else if (sc.type !== 'all') {
      return 'Geçersiz kapsam';
    }
  }
  return null;
}

function checkTrade(state: GameState, t: Trade): string | null {
  const from = player(state, t.fromId);
  const to = player(state, t.toId);
  if (from.bankrupt || to.bankrupt) return 'Oyuncu iflas etmiş';
  return checkBundle(state, from, t.give) ?? checkBundle(state, to, t.take);
}

/** Teklif her an gönderilebilir; kabul açık artırma dışında her fazda. */
const NO_TRADE_PHASES: GameState['phase'][] = ['lobby', 'start-roll', 'finished'];
const MAX_OPEN_PER_PLAYER = 6;

const tradesOf = (state: GameState) => (state.trades ??= []);

function tradePropose(state: GameState, a: Extract<Action, { type: 'trade-propose' }>): string | null {
  if (NO_TRADE_PHASES.includes(state.phase)) return 'Şu an takas yapılamaz';
  if (a.playerId === a.toId) return 'Kendinle takas yapamazsın';
  const from = player(state, a.playerId);
  const to = player(state, a.toId);
  if (from.bankrupt || to.bankrupt) return 'İflas etmiş oyuncuyla takas yapılamaz';
  if (tradesOf(state).filter((t) => t.fromId === a.playerId).length >= MAX_OPEN_PER_PLAYER) {
    return `En fazla ${MAX_OPEN_PER_PLAYER} açık teklifin olabilir`;
  }
  if (emptyBundle(a.give) && emptyBundle(a.take)) return 'Boş takas';
  // Revize: gelen teklifin yerine karşı teklif
  let replaced: Trade | undefined;
  if (a.replaces !== undefined) {
    replaced = tradesOf(state).find((t) => t.id === a.replaces);
    if (!replaced || replaced.toId !== a.playerId || replaced.fromId !== a.toId) return 'Revize edilecek teklif bulunamadı';
  }
  const t: Trade = { fromId: a.playerId, toId: a.toId, give: a.give, take: a.take, settlesDebt: false };
  const err = checkTrade(state, t);
  if (err) return err;
  const id = state.nextTradeId ?? 1;
  state.nextTradeId = id + 1;
  if (replaced) {
    state.trades = tradesOf(state).filter((x) => x !== replaced);
    setTradeStatus(state, replaced.id, 'countered');
  }
  tradesOf(state).push({ ...t, id });
  (state.tradeHistory ??= []).push({ ...structuredClone(t), id, status: 'pending' });
  if (state.tradeHistory.length > 40) state.tradeHistory.shift();
  log(state, `${from.name}, ${to.name} oyuncusuna ${replaced ? 'karşı teklif' : 'takas teklifi'} gönderdi. #takas${id}`);
  return null;
}

function transferSquare(state: GameState, sqId: number, toId: string) {
  const prop = state.properties[sqId]!;
  const oldOwner = prop.ownerId;
  prop.ownerId = toId;
  // Arsa el değiştirince o arsaya verilmiş kapitülasyonlar geçersiz olur.
  state.capitulations = state.capitulations.filter(
    (c) => !(c.scope.type === 'square' && c.scope.squareId === sqId && c.grantorId === oldOwner),
  );
}

function findTrade(state: GameState, tradeId: number | undefined, predicate: (t: Trade) => boolean): Trade | undefined {
  const list = tradesOf(state);
  return tradeId === undefined ? list.find(predicate) : list.find((t) => t.id === tradeId && predicate(t));
}

function tradeAccept(state: GameState, playerId: string, tradeId?: number): string | null {
  const t = findTrade(state, tradeId, (x) => x.toId === playerId);
  if (!t) return 'Bu teklif sana değil ya da artık yok';
  if (NO_TRADE_PHASES.includes(state.phase)) return 'Şu an takas yapılamaz';
  if (state.phase === 'auction') return 'Açık artırma bitince kabul edebilirsin';
  const err = checkTrade(state, t);
  if (err) return `Teklif artık geçersiz: ${err}`;
  const from = player(state, t.fromId);
  const to = player(state, t.toId);

  const move = (giver: Player, taker: Player, b: TradeBundle) => {
    giver.cash -= b.cash;
    taker.cash += b.cash;
    giver.jailCards -= b.jailCards;
    taker.jailCards += b.jailCards;
    for (const id of b.squares) transferSquare(state, id, taker.id);
  };
  move(from, to, t.give);
  move(to, from, t.take);
  const grant = (giver: Player, holder: Player, b: TradeBundle) => {
    for (const g of b.grants) {
      state.capitulations.push({
        id: state.nextCapId++,
        holderId: holder.id,
        grantorId: giver.id,
        scope: g.scope,
        discountPct: g.discountPct,
        usesLeft: g.uses,
      });
    }
  };
  grant(from, to, t.give);
  grant(to, from, t.take);

  state.trades = tradesOf(state).filter((x) => x !== t);
  setTradeStatus(state, t.id, 'accepted');
  st(state, from.id).trades += 1;
  st(state, to.id).trades += 1;
  log(state, `${to.name} takası kabul etti (${from.name} ↔ ${to.name}).${t.id ? ` #takas${t.id}` : ''}`);
  return null;
}

/** Oyuncunun dahil olduğu tüm bekleyen teklifleri düşürür (iflas, atılma). */
function voidTradesOf(state: GameState, playerId: string) {
  for (const t of tradesOf(state)) if (t.fromId === playerId || t.toId === playerId) setTradeStatus(state, t.id, 'void');
  state.trades = tradesOf(state).filter((t) => t.fromId !== playerId && t.toId !== playerId);
}

function setTradeStatus(state: GameState, id: number | undefined, status: TradeRecord['status']) {
  const rec = id ? state.tradeHistory?.find((r) => r.id === id) : undefined;
  if (rec) rec.status = status;
}

function tradeReject(state: GameState, playerId: string, how: 'reject' | 'cancel', tradeId?: number): string | null {
  const t = findTrade(state, tradeId, (x) => (how === 'reject' ? x.toId === playerId : x.fromId === playerId));
  if (!t) return how === 'reject' ? 'Bu teklif sana değil ya da artık yok' : 'Bu teklif senin değil ya da artık yok';
  state.trades = tradesOf(state).filter((x) => x !== t);
  const who = player(state, playerId).name;
  setTradeStatus(state, t.id, how === 'reject' ? 'rejected' : 'cancelled');
  const tag = t.id ? ` #takas${t.id}` : '';
  log(state, how === 'reject' ? `${who} takas teklifini reddetti.${tag}` : `${who} takas teklifini geri çekti.${tag}`);
  return null;
}
