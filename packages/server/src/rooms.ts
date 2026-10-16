import { randomBytes } from 'node:crypto';
import { PAWNS, type GameState } from '@monopoly/shared';

export interface RoomPlayer {
  /** Kalıcı oyuncu kimliği (tarayıcıdaki token'dan türetilir, soket kimliği değil). */
  id: string;
  name: string;
  color: string;
  connected: boolean;
  /** Oda sahibi tarafından atıldı; tekrar giremez. */
  kicked?: boolean;
  /** Lobide seçilen piyon */
  pawn: string;
  /** Lobide "hazırım" dedi mi */
  ready: boolean;
}

/** Lobide oda sahibinin seçtiği ayarlar (herkes görür). */
export interface LobbySettings {
  autoAuction: boolean;
  startingCash: number;
  passGoBonus: number;
  jailFine: number;
  auctionSeconds: number;
  groupCards: boolean;
}

export const DEFAULT_LOBBY_SETTINGS: LobbySettings = {
  autoAuction: true,
  startingCash: 1500,
  passGoBonus: 200,
  jailFine: 50,
  auctionSeconds: 10,
  groupCards: true,
};

export interface ChatMessage {
  id: number;
  from: string;
  text: string;
  at: number;
}

export interface Room {
  code: string;
  players: RoomPlayer[];
  chat: ChatMessage[];
  game: GameState | null;
  settings: LobbySettings;
  /** Odada oynanan oyunların skor tablosu (oyuncu kimliğine göre) */
  scores: Record<string, { name: string; color: string; pawn: string; wins: number; games: number }>;
  /** Kaçıncı oyun; bitmiş oyun bir kez sayılsın diye */
  gameNo: number;
  recordedGameNo: number;
  /** Açık artırma geri sayımı */
  auctionTimer: ReturnType<typeof setTimeout> | null;
  auctionKey: string | null;
  auctionEndsAt: number | null;
  /** Bağlantısı kopan oyuncunun sırasını geçirme geri sayımı */
  turnTimer: ReturnType<typeof setTimeout> | null;
  turnKey: string | null;
  turnEndsAt: number | null;
  /** Sıra süresi: hangi turun süresi, ne zaman biter, duraklatıldıysa ne zaman */
  turnNoSeen: number | null;
  turnDeadline: number;
  pausedAt: number | null;
  /** Oyuncunun bağlantısı ne zamandır kopuk */
  offlineSince: Record<string, number>;
  /** Satacak bir şeyi kalmayan borçlu için kısa bekleme sonrası iflas */
  bankruptTimer: ReturnType<typeof setTimeout> | null;
  /** Son hareket zamanı (eski odaları silmek için). */
  lastActivity: number;
}

/** Oda sahibi: atılmamış ilk oyuncu. */
export const hostOf = (room: Room) => room.players.find((p) => !p.kicked) ?? null;

export const MAX_ROOM_PLAYERS = 6;
// Oyuncu renkleri grup şerit renklerinden (kahve, açık mavi, pembe, turuncu, kırmızı, sarı, yeşil, lacivert) ayrışacak şekilde seçildi.
export const PLAYER_COLORS = ['#19e3c4', '#b26bff', '#b8f03a', '#ff7f66', '#e4e8f0', '#6f86ff'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // karışan harfler (0/O, 1/I) yok

/** Oda ve oyuncu kayıtları. Şimdilik bellekte tutulur. */
export class RoomStore {
  private rooms = new Map<string, Room>();

  generateCode(): string {
    for (;;) {
      const bytes = randomBytes(5);
      let code = '';
      for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
      if (!this.rooms.has(code)) return code;
    }
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  /** Diskten okunan odayı belleğe koyar; kimse bağlı değildir. */
  restore(data: {
    code: string;
    players: Room['players'];
    chat: Room['chat'];
    game: Room['game'];
    settings?: LobbySettings;
    scores?: Room['scores'];
    gameNo?: number;
    recordedGameNo?: number;
    savedAt: number;
  }): Room {
    const room: Room = {
      code: data.code,
      players: data.players.map((p, i) => ({ ...p, pawn: p.pawn ?? PAWNS[i % PAWNS.length]!, ready: false, connected: false })),
      settings: { ...DEFAULT_LOBBY_SETTINGS, ...data.settings },
      scores: data.scores ?? {},
      gameNo: data.gameNo ?? 0,
      recordedGameNo: data.recordedGameNo ?? 0,
      chat: data.chat,
      game: data.game,
      auctionTimer: null,
      auctionKey: null,
      auctionEndsAt: null,
      turnTimer: null,
      turnKey: null,
      turnEndsAt: null,
      turnNoSeen: null,
      turnDeadline: 0,
      pausedAt: null,
      offlineSince: {},
      bankruptTimer: null,
      lastActivity: data.savedAt,
    };
    for (const gp of room.game?.players ?? []) gp.connected = false;
    this.rooms.set(room.code, room);
    return room;
  }

  all(): Room[] {
    return [...this.rooms.values()];
  }

  delete(code: string) {
    this.rooms.delete(code);
  }

  codes(): string[] {
    return [...this.rooms.keys()];
  }

  create(): Room {
    const room: Room = {
      code: this.generateCode(),
      players: [],
      chat: [],
      game: null,
      settings: { ...DEFAULT_LOBBY_SETTINGS },
      scores: {},
      gameNo: 0,
      recordedGameNo: 0,
      auctionTimer: null,
      auctionKey: null,
      auctionEndsAt: null,
      turnTimer: null,
      turnKey: null,
      turnEndsAt: null,
      turnNoSeen: null,
      turnDeadline: 0,
      pausedAt: null,
      offlineSince: {},
      bankruptTimer: null,
      lastActivity: Date.now(),
    };
    this.rooms.set(room.code, room);
    return room;
  }

  /** Odaya katılır ya da aynı token ile geri bağlanır. */
  join(code: string, playerId: string, name: string): { room: Room; player: RoomPlayer } | { error: string } {
    const room = this.get(code);
    if (!room) return { error: 'Oda bulunamadı' };
    let player = room.players.find((p) => p.id === playerId);
    if (player?.kicked) return { error: 'Bu odadan atıldın' };
    delete room.offlineSince[playerId];
    if (player) {
      player.connected = true;
      // Oyun başladıktan sonra ad değişmez (oyun durumundaki ad ile tutarlı kalsın)
      if (!room.game) player.name = name;
    } else {
      if (room.players.filter((p) => !p.kicked).length >= MAX_ROOM_PLAYERS) return { error: 'Oda dolu' };
      const color = PLAYER_COLORS.find((c) => !room.players.some((p) => p.color === c)) ?? PLAYER_COLORS[0]!;
      const pawn = PAWNS.find((pw) => !room.players.some((p) => !p.kicked && p.pawn === pw)) ?? PAWNS[0];
      player = { id: playerId, name, color, connected: true, pawn, ready: false };
      room.players.push(player);
    }
    setGameConnected(room, playerId, true);
    return { room, player };
  }

  disconnect(code: string, playerId: string) {
    const room = this.get(code);
    const player = room?.players.find((p) => p.id === playerId);
    if (!room || !player) return;
    player.connected = false;
    room.offlineSince[playerId] = Date.now();
    setGameConnected(room, playerId, false);
  }

  addChat(room: Room, from: string, text: string): ChatMessage {
    const last = room.chat[room.chat.length - 1];
    const msg: ChatMessage = { id: (last?.id ?? 0) + 1, from, text, at: Date.now() };
    room.chat.push(msg);
    if (room.chat.length > 100) room.chat.shift();
    return msg;
  }
}

function setGameConnected(room: Room, playerId: string, connected: boolean) {
  const gp = room.game?.players.find((p) => p.id === playerId);
  if (gp) gp.connected = connected;
}
