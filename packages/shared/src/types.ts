export type Phase =
  | 'lobby'
  | 'start-roll' // sıra belirleme zarları (eşitlikte tekrar)
  | 'roll' // sıradaki oyuncu zar atacak
  | 'decision' // sahipsiz arsa: al ya da vazgeç
  | 'auction' // açık artırma
  | 'jail' // hapisteki oyuncunun seçimi
  | 'debt' // borç için varlık sat, ipotek et
  | 'end-turn' // ev yap, turu bitir
  | 'choose' // kart bir seçim istiyor (yer değiştir / bedava ev)
  | 'finished';

export interface Settings {
  /** Oyun başında seçilir, sonra değişmez. */
  autoAuction: boolean;
  startingCash: number;
  passGoBonus: number;
  jailFine: number;
  /** 0.10 = %10 */
  mortgageInterest: number;
  auctionSeconds: number;
  /** Arkadaş grubuna özel ek Şans/Kasa kartları */
  groupCards: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  autoAuction: true,
  startingCash: 1500,
  passGoBonus: 200,
  jailFine: 50,
  mortgageInterest: 0.1,
  auctionSeconds: 10,
  groupCards: true,
};

import type { ColorGroup } from './board';

export type CapScope =
  | { type: 'square'; squareId: number }
  | { type: 'group'; group: ColorGroup }
  | { type: 'all' };

/** Takasta verilen kapitülasyon: verenin arsalarında karşı tarafa kira indirimi. */
export interface CapGrant {
  scope: CapScope;
  /** 1-100 */
  discountPct: number;
  /** null = sınırsız geçiş */
  uses: number | null;
}

export interface Capitulation {
  id: number;
  /** İndirimi kullanan (kirayı ödeyen) oyuncu */
  holderId: string;
  /** Arsaların sahibi (kirayı alan) */
  grantorId: string;
  scope: CapScope;
  discountPct: number;
  usesLeft: number | null;
}

export interface TradeBundle {
  cash: number;
  squares: number[];
  jailCards: number;
  grants: CapGrant[];
}

export interface Trade {
  /** Takas geçmişindeki kaydın numarası */
  id?: number;
  fromId: string;
  toId: string;
  /** Teklifi yapanın verdikleri */
  give: TradeBundle;
  /** Karşı tarafın vereceği */
  take: TradeBundle;
  /** Borç fazında: kabul edilirse kiranın ödenmiş sayılması için teklif. */
  settlesDebt: boolean;
}

export interface PlayerStats {
  rentPaid: number;
  rentReceived: number;
  doubles: number;
  jailed: number;
  bought: number;
  cards: number;
  passedGo: number;
  maxWorth: number;
  trades: number;
}

export interface Move {
  seq: number;
  playerId: string;
  from: number;
  to: number;
  /** walk: ileri adım adım, back: geri adım adım, jump: uçarak */
  kind: 'walk' | 'back' | 'jump';
}

export interface TradeRecord extends Trade {
  id: number;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'void' | 'countered';
}

export interface Player {
  id: string;
  name: string;
  color: string;
  /** Seçilen piyon (PAWNS içinden) */
  pawn?: string;
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailCards: number;
  bankrupt: boolean;
  connected: boolean;
}

export interface PropertyState {
  squareId: number;
  ownerId: string | null;
  /** 0-4 ev, 5 = otel */
  houses: number;
  mortgaged: boolean;
}

export interface Debt {
  debtorId: string;
  /** null = banka */
  creditorId: string | null;
  /** Doluysa tutar bu oyuncular arasında eşit bölüşülür (creditorId yok sayılır). */
  splitAmong?: string[];
  amount: number;
  reason: string;
}

export interface Auction {
  squareId: number;
  /** null = banka */
  sellerId: string | null;
  /** Açılış fiyatı: yazılı fiyatın yarısı */
  startBid: number;
  highBid: number;
  highBidderId: string | null;
  /** Teklif geçmişi (en yeni sonda). */
  bids?: { playerId: string; amount: number }[];
  /** Kendi arsasını açık artırmaya çıkaran oyuncuda: bittikten sonra dönülecek faz. */
  resumePhase?: Phase;
}

export interface GameState {
  roomCode: string;
  hostId: string;
  settings: Settings;
  phase: Phase;
  /** Sıra belirlendikten sonra oyun sırasıdır. */
  players: Player[];
  currentPlayerId: string;
  properties: Record<number, PropertyState>;
  dice: [number, number] | null;
  doublesCount: number;
  /** Bu zar çift olduğu için oyuncu çözümden sonra tekrar atacak. */
  extraRoll: boolean;
  /** Borç ödendikten sonra yapılacak hareket (hapis cezası sonrası). */
  pendingMove: number | null;
  /** Sıra belirleme: sıralı gruplar, eşit olanlar aynı grupta. */
  startGroups: string[][];
  startRolls: Record<string, number>;
  /** Açık borçlar (oyuncu başına en fazla bir). Doluyken faz 'debt'. */
  debts: Debt[];
  auction: Auction | null;
  /** Bu tur ev dikilen arsalar (arsa başına tur başına 1 ev). */
  builtThisTurn: number[];
  /** Kart destesi sıraları (kart numaraları). Sunucu istemciye boş gönderir. */
  decks: { chance: number[]; chest: number[] };
  /** Hapisten Çık kartı oyuncuda mı (desteye dönene kadar). */
  jailCardOut: { chance: boolean; chest: boolean };
  /** Son çekilen kart (arayüzde gösterilir). */
  lastCard: { deck: 'chance' | 'chest'; text: string; playerId: string } | null;
  /** Eski tek takas alanı (geriye uyum, artık kullanılmaz). */
  trade?: Trade | null;
  /** Bekleyen takas teklifleri (aynı anda birden çok, turlar boyunca durur). */
  trades?: Trade[];
  /** Piyon hareketleri (arayüz animasyonu için). */
  moves?: Move[];
  moveSeq?: number;
  capitulations: Capitulation[];
  nextCapId: number;
  /** Teklif edilen takasların kaydı (günlükten tıklanınca gösterilir). */
  tradeHistory?: TradeRecord[];
  nextTradeId?: number;
  /** Kartın istediği seçim (faz 'choose'). */
  pendingChoice?: { kind: 'swap' | 'freeHouse'; playerId: string; options: (string | number)[] } | null;
  /** Oyuncunun atlayacağı tur sayısı ("bir tur bekle" kartı). */
  skipTurns?: Record<string, number>;
  /** Her tur başında artar (sıra süresi için). */
  turnNo?: number;
  /** Oyun sonu istatistikleri */
  stats?: Record<string, PlayerStats>;
  /** Tur tur oyuncu varlıkları (grafik için). */
  history?: { turn: number; w: Record<string, number> }[];
  /** Son zarı kim attı (sıra belirleme dahil) */
  lastRollBy?: string | null;
  /** Her zar atışında artar (arayüz zar animasyonu için). */
  rollSeq: number;
  /** Elenme sırası (ilk elenen başta). */
  eliminated: string[];
  /** Günlükte art arda aynı tür olayları tek satırda toplamak için (iç kullanım). */
  logKey?: string;
  logItems?: string[];
  winnerId: string | null;
  log: string[];
  /** Her değişiklikte artar. */
  version: number;
}

export type Action =
  | { type: 'start-roll'; playerId: string; dice: [number, number] }
  | { type: 'roll'; playerId: string; dice: [number, number] }
  | { type: 'buy'; playerId: string }
  | { type: 'decline'; playerId: string }
  | { type: 'bid'; playerId: string; amount: number }
  | { type: 'auction-end' }
  /** Sadece sunucu: bağlantısı kopuk oyuncunun sırasını geçirir. */
  | { type: 'skip-turn'; reason?: 'offline' | 'timeout' }
  /** Sadece sunucu: süresi dolan oyuncu adına otomatik oynar (zar atar, almaz, borcu kapatır). */
  | { type: 'auto-play'; dice: [number, number]; reason?: 'offline' | 'timeout' }
  /** Sadece sunucu: oda sahibinin attığı oyuncuyu iflas ettirir. */
  | { type: 'kick'; targetId: string }
  | { type: 'auction-start'; playerId: string; squareId: number; startBid?: number }
  | { type: 'jail-pay'; playerId: string }
  | { type: 'jail-card'; playerId: string }
  | { type: 'jail-roll'; playerId: string; dice: [number, number] }
  | { type: 'build-house'; playerId: string; squareId: number }
  | { type: 'sell-house'; playerId: string; squareId: number }
  | { type: 'mortgage'; playerId: string; squareId: number }
  | { type: 'unmortgage'; playerId: string; squareId: number }
  | { type: 'pay-debt'; playerId: string }
  | { type: 'declare-bankruptcy'; playerId: string }
  | { type: 'end-turn'; playerId: string }
  | {
      type: 'trade-propose';
      playerId: string;
      toId: string;
      give: TradeBundle;
      take: TradeBundle;
      settlesDebt: boolean;
      /** Revize: bu teklif, gelen şu teklifin yerine karşı teklif */
      replaces?: number;
    }
  | { type: 'trade-accept'; playerId: string; tradeId?: number }
  | { type: 'trade-reject'; playerId: string; tradeId?: number }
  | { type: 'trade-cancel'; playerId: string; tradeId?: number }
  /** Sadece sunucu: parası eksi ve satacak bir şeyi kalmayan oyuncuyu iflas ettirir. */
  | { type: 'auto-bankrupt'; playerId: string }
  | { type: 'choose'; playerId: string; targetId?: string; squareId?: number };

export type ApplyResult = { ok: true; state: GameState } | { ok: false; error: string };
