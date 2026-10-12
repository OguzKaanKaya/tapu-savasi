import { randomInt } from 'node:crypto';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAWNS, applyAction, createGame } from '@monopoly/shared';
import express from 'express';
import { Server } from 'socket.io';
import { z } from 'zod';
import { clientActionSchema, toEngineAction } from './actions';
import { Persistence } from './persistence';
import { RoomStore, hostOf, type Room } from './rooms';

const joinSchema = z.object({
  code: z.string().trim().min(1).max(12).optional(),
  name: z.string().trim().min(1).max(20),
  token: z.string().min(8).max(100),
});
const chatSchema = z.object({ text: z.string().trim().min(1).max(300) });
const kickSchema = z.object({ playerId: z.string().min(1).max(64) });
const pawnSchema = z.object({ pawn: z.enum(PAWNS) });
const readySchema = z.object({ ready: z.boolean() });
const settingsSchema = z.object({
  autoAuction: z.boolean(),
  startingCash: z.number().int().min(100).max(100_000),
  passGoBonus: z.number().int().min(0).max(10_000),
  jailFine: z.number().int().min(0).max(10_000),
  auctionSeconds: z.number().int().min(5).max(120),
});
const startSchema = z.object({
  autoAuction: z.boolean(),
  startingCash: z.number().int().min(100).max(100_000).optional(),
  passGoBonus: z.number().int().min(0).max(10_000).optional(),
  jailFine: z.number().int().min(0).max(10_000).optional(),
  auctionSeconds: z.number().int().min(5).max(120).optional(),
});

type Ack = (r: unknown) => void;

/** Token'dan kalıcı oyuncu kimliği türet (token'ı sunucuda saklamamak için). */
const idFromToken = (token: string) => createHash('sha256').update(token).digest('hex').slice(0, 16);

const publicRoom = (room: Room) => ({
  code: room.code,
  hostId: hostOf(room)?.id ?? null,
  players: room.players
    .filter((p) => !p.kicked)
    .map((p) => ({ id: p.id, name: p.name, color: p.color, connected: p.connected, pawn: p.pawn, ready: p.ready })),
  settings: room.settings,
  chat: room.chat,
});

// Kart destesi sırası gizli kalır: istemciye boş gönderilir.
const publicGame = (room: Room) => ({
  state: room.game ? { ...room.game, decks: { chance: [], chest: [] } } : room.game,
  auctionEndsAt: room.auctionEndsAt,
  turnSkipEndsAt: room.turnEndsAt,
});

export interface AppOptions {
  /** Doluysa odalar bu klasöre kaydedilir ve açılışta geri yüklenir. */
  dataDir?: string;
  /** Sıradaki oyuncunun bağlantısı koparsa sırası kaç saniye sonra geçer (varsayılan 60). */
  disconnectSeconds?: number;
}

export function createApp(options: AppOptions = {}): {
  httpServer: HttpServer;
  io: Server;
  rooms: RoomStore;
  flush: () => void;
} {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, { cors: { origin: false } });
  const rooms = new RoomStore();
  const disconnectMs = (options.disconnectSeconds ?? Number(process.env.DISCONNECT_SECONDS ?? 60)) * 1000;
  const store = options.dataDir ? new Persistence(options.dataDir) : null;
  /** Odayı hareketli işaretler ve diske yazdırır. */
  const touch = (room: Room) => {
    room.lastActivity = Date.now();
    store?.save(room);
  };

  app.get('/health', (_req, res) => res.json({ ok: true }));

  // Derlenmiş istemci varsa aynı adresten sun (tek servis, tek link)
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dist = path.resolve(here, '../../client/dist');
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  const broadcastGame = (room: Room) => io.to(room.code).emit('game:state', publicGame(room));
  const broadcastRoom = (room: Room) => io.to(room.code).emit('room:state', publicRoom(room));

  /**
   * Açık artırma geri sayımı: her yeni teklifte sıfırlanır, süre dolunca sunucu
   * `auction-end` uygular. Faz açık artırma değilse zamanlayıcı temizlenir.
   */
  function syncAuctionTimer(room: Room) {
    const game = room.game;
    const auction = game?.phase === 'auction' ? game.auction : null;
    if (!game || !auction) {
      if (room.auctionTimer) clearTimeout(room.auctionTimer);
      room.auctionTimer = null;
      room.auctionKey = null;
      room.auctionEndsAt = null;
      return;
    }
    const key = `${auction.squareId}:${auction.highBid}:${auction.highBidderId}`;
    if (key === room.auctionKey && room.auctionTimer) return;
    if (room.auctionTimer) clearTimeout(room.auctionTimer);
    const ms = game.settings.auctionSeconds * 1000;
    room.auctionKey = key;
    room.auctionEndsAt = Date.now() + ms;
    room.auctionTimer = setTimeout(() => {
      if (!room.game || room.game.phase !== 'auction') return;
      const r = applyAction(room.game, { type: 'auction-end' });
      if (r.ok) room.game = r.state;
      room.auctionTimer = null;
      syncAuctionTimer(room);
      syncTurnTimer(room);
      touch(room);
      broadcastGame(room);
    }, ms);
    room.auctionTimer.unref?.();
  }

  /**
   * Bağlantısı kopuk oyuncu oyunu bekletiyorsa geri sayım başlar; süre dolunca
   * sırası geçer (sıra belirlemede otomatik zar atılır). Odada kimse bağlı değilse işlemez.
   */
  function syncTurnTimer(room: Room) {
    const game = room.game;
    const anyOnline = room.players.some((p) => p.connected && !p.kicked);
    const offline = (id: string) => room.players.find((p) => p.id === id)?.connected === false;
    let key: string | null = null;
    if (game && anyOnline) {
      if (game.phase === 'start-roll') {
        const group = game.startGroups.find((g) => g.length > 1) ?? [];
        if (group.some((id) => game.startRolls[id] === undefined && offline(id))) key = `start-roll:${group.join(',')}`;
      } else if (['roll', 'jail', 'end-turn', 'decision'].includes(game.phase) && offline(game.currentPlayerId)) {
        key = `${game.currentPlayerId}:${game.phase}`;
      }
    }
    if (!key) {
      if (room.turnTimer) clearTimeout(room.turnTimer);
      room.turnTimer = null;
      room.turnKey = null;
      room.turnEndsAt = null;
      return;
    }
    if (key === room.turnKey && room.turnTimer) return;
    if (room.turnTimer) clearTimeout(room.turnTimer);
    room.turnKey = key;
    room.turnEndsAt = Date.now() + disconnectMs;
    room.turnTimer = setTimeout(() => {
      room.turnTimer = null;
      room.turnKey = null;
      room.turnEndsAt = null;
      const g = room.game;
      if (!g) return;
      if (g.phase === 'start-roll') {
        for (const id of g.startGroups.find((x) => x.length > 1) ?? []) {
          if (offline(id) && room.game!.startRolls[id] === undefined) {
            const r = applyAction(room.game!, toEngineAction({ type: 'start-roll' }, id));
            if (r.ok) room.game = r.state;
          }
        }
      } else {
        const r = applyAction(g, { type: 'skip-turn' });
        if (r.ok) room.game = r.state;
      }
      syncAuctionTimer(room);
      syncTurnTimer(room);
      touch(room);
      broadcastGame(room);
    }, disconnectMs);
    room.turnTimer.unref?.();
  }

  /** Lobide bağlı herkes (en az 2 kişi) hazırsa oyunu oda ayarlarıyla başlatır. */
  function tryAutoStart(room: Room) {
    if (room.game) return;
    const here = room.players.filter((p) => p.connected && !p.kicked);
    if (here.length < 2 || !here.every((p) => p.ready)) return;
    const host = hostOf(room);
    room.game = createGame(
      room.code,
      host?.id ?? here[0]!.id,
      here.map((p) => ({ id: p.id, name: p.name, color: p.color, pawn: p.pawn })),
      room.settings,
      () => randomInt(0, 2 ** 30) / 2 ** 30,
    );
    for (const p of room.players) p.ready = false;
    syncAuctionTimer(room);
    syncTurnTimer(room);
    touch(room);
    broadcastRoom(room);
    broadcastGame(room);
  }

  // Açılışta kayıtlı odaları geri yükle; açık artırma sürüyorsa geri sayımı yeniden başlat.
  if (store) {
    for (const saved of store.loadAll()) syncAuctionTimer(rooms.restore(saved));
    const prune = setInterval(() => {
      for (const room of rooms.all()) {
        if (Date.now() - room.lastActivity > 14 * 24 * 3600 * 1000) {
          rooms.delete(room.code);
          store.remove(room.code);
        }
      }
    }, 6 * 3600 * 1000);
    prune.unref?.();
  }

  io.on('connection', (socket) => {
    let session: { code: string; playerId: string } | null = null;

    socket.on('room:join', (raw, ack?: Ack) => {
      const parsed = joinSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Geçersiz bilgi' });
      const { name, token } = parsed.data;
      const playerId = idFromToken(token);
      const room = parsed.data.code ? rooms.get(parsed.data.code) : rooms.create();
      if (!room) return ack?.({ ok: false, error: 'Oda bulunamadı' });

      const result = rooms.join(room.code, playerId, name);
      if ('error' in result) return ack?.({ ok: false, error: result.error });

      session = { code: room.code, playerId };
      void socket.join(room.code);
      socket.data.playerId = playerId;
      ack?.({ ok: true, playerId });
      syncTurnTimer(room);
      touch(room);
      broadcastRoom(room);
      if (room.game) {
        room.game.version += 1; // bağlantı durumu değişti
        broadcastGame(room);
      }
    });

    socket.on('chat:send', (raw, ack?: Ack) => {
      if (!session) return ack?.({ ok: false, error: 'Önce odaya katıl' });
      const parsed = chatSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Geçersiz mesaj' });
      const room = rooms.get(session.code);
      const player = room?.players.find((p) => p.id === session!.playerId);
      if (!room || !player) return ack?.({ ok: false, error: 'Oda yok' });
      const msg = rooms.addChat(room, player.name, parsed.data.text);
      touch(room);
      io.to(room.code).emit('chat:message', msg);
      ack?.({ ok: true });
    });

    socket.on('game:start', (raw, ack?: Ack) => {
      if (!session) return ack?.({ ok: false, error: 'Önce odaya katıl' });
      const parsed = startSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Geçersiz ayar' });
      const room = rooms.get(session.code);
      if (!room) return ack?.({ ok: false, error: 'Oda yok' });
      if (hostOf(room)?.id !== session.playerId) return ack?.({ ok: false, error: 'Oyunu sadece oda sahibi başlatır' });
      if (room.game && room.game.phase !== 'finished') return ack?.({ ok: false, error: 'Oyun zaten başladı' });
      const here = room.players.filter((p) => p.connected && !p.kicked);
      if (here.length < 2) return ack?.({ ok: false, error: 'En az 2 oyuncu gerekli' });

      room.game = createGame(
        room.code,
        session.playerId,
        here.map((p) => ({ id: p.id, name: p.name, color: p.color, pawn: p.pawn })),
        Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined)),
        () => randomInt(0, 2 ** 30) / 2 ** 30,
      );
      syncAuctionTimer(room);
      syncTurnTimer(room);
      touch(room);
      ack?.({ ok: true });
      broadcastGame(room);
    });

    socket.on('game:action', (raw, ack?: Ack) => {
      if (!session) return ack?.({ ok: false, error: 'Önce odaya katıl' });
      const parsed = clientActionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Geçersiz komut' });
      const room = rooms.get(session.code);
      if (!room?.game) return ack?.({ ok: false, error: 'Oyun başlamadı' });

      const result = applyAction(room.game, toEngineAction(parsed.data, session.playerId, { doublesCount: room.game.doublesCount }));
      if (!result.ok) return ack?.({ ok: false, error: result.error });
      room.game = result.state;
      syncAuctionTimer(room);
      syncTurnTimer(room);
      touch(room);
      ack?.({ ok: true });
      broadcastGame(room);
    });

    /**
     * Odadan çıkış (ana menüye dön). Lobi/oyun sonunda oyuncu odadan silinir (oda boşalırsa oda da silinir).
     * Oyun sürüyorsa sadece bağlantı kopar; aynı kodla geri dönebilir.
     */
    socket.on('room:leave', (_raw, ack?: Ack) => {
      if (!session) return ack?.({ ok: true });
      const { code, playerId } = session;
      session = null;
      socket.data.playerId = undefined;
      void socket.leave(code);
      const room = rooms.get(code);
      if (!room) return ack?.({ ok: true });
      if (!room.game || room.game.phase === 'finished') {
        room.players = room.players.filter((p) => p.id !== playerId);
        if (room.players.filter((p) => !p.kicked).length === 0) {
          if (room.auctionTimer) clearTimeout(room.auctionTimer);
          if (room.turnTimer) clearTimeout(room.turnTimer);
          rooms.delete(room.code);
          store?.remove(room.code);
          return ack?.({ ok: true });
        }
      } else {
        rooms.disconnect(code, playerId);
      }
      syncTurnTimer(room);
      touch(room);
      ack?.({ ok: true });
      broadcastRoom(room);
      if (room.game) {
        room.game.version += 1;
        broadcastGame(room);
      }
          });

    /** Lobide piyon seçimi (herkes farklı piyon). */
    socket.on('room:pawn', (raw, ack?: Ack) => {
      const room = session ? rooms.get(session.code) : undefined;
      const me = room?.players.find((p) => p.id === session?.playerId);
      if (!room || !me) return ack?.({ ok: false, error: 'Önce odaya katıl' });
      if (room.game) return ack?.({ ok: false, error: 'Oyun başladı, piyon değişmez' });
      const parsed = pawnSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Geçersiz piyon' });
      if (room.players.some((p) => p.id !== me.id && !p.kicked && p.pawn === parsed.data.pawn)) {
        return ack?.({ ok: false, error: 'Bu piyonu başkası seçti' });
      }
      me.pawn = parsed.data.pawn;
      touch(room);
      ack?.({ ok: true });
      broadcastRoom(room);
    });

    /** Hazırım / hazır değilim. Herkes hazır olunca oyun başlar. */
    socket.on('room:ready', (raw, ack?: Ack) => {
      const room = session ? rooms.get(session.code) : undefined;
      const me = room?.players.find((p) => p.id === session?.playerId);
      if (!room || !me) return ack?.({ ok: false, error: 'Önce odaya katıl' });
      if (room.game) return ack?.({ ok: false, error: 'Oyun zaten başladı' });
      const parsed = readySchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Geçersiz istek' });
      me.ready = parsed.data.ready;
      touch(room);
      ack?.({ ok: true });
      broadcastRoom(room);
      tryAutoStart(room);
    });

    /** Oda sahibi lobide oyun ayarlarını değiştirir (diğerlerinin hazır durumu sıfırlanır). */
    socket.on('room:settings', (raw, ack?: Ack) => {
      const room = session ? rooms.get(session.code) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Önce odaya katıl' });
      if (hostOf(room)?.id !== session!.playerId) return ack?.({ ok: false, error: 'Ayarları sadece oda sahibi değiştirir' });
      if (room.game) return ack?.({ ok: false, error: 'Oyun başladı, ayarlar değişmez' });
      const parsed = settingsSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Geçersiz ayar' });
      room.settings = parsed.data;
      for (const p of room.players) if (p.id !== session!.playerId) p.ready = false;
      touch(room);
      ack?.({ ok: true });
      broadcastRoom(room);
    });

    /** Oyun bitince oda sahibi herkesi lobiye döndürür (yeni oyun için hazır verilir). */
    socket.on('room:reset', (_raw, ack?: Ack) => {
      const room = session ? rooms.get(session.code) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Önce odaya katıl' });
      if (hostOf(room)?.id !== session!.playerId) return ack?.({ ok: false, error: 'Sadece oda sahibi' });
      if (room.game && room.game.phase !== 'finished') return ack?.({ ok: false, error: 'Oyun bitmedi' });
      room.game = null;
      for (const p of room.players) p.ready = false;
      syncAuctionTimer(room);
      syncTurnTimer(room);
      touch(room);
      ack?.({ ok: true });
      broadcastRoom(room);
      broadcastGame(room);
    });

    /** Oda sahibi bir oyuncuyu atar: oyunda iflas ettirilir, odaya bir daha giremez. */
    socket.on('room:kick', async (raw, ack?: Ack) => {
      if (!session) return ack?.({ ok: false, error: 'Önce odaya katıl' });
      const parsed = kickSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, error: 'Geçersiz istek' });
      const room = rooms.get(session.code);
      if (!room) return ack?.({ ok: false, error: 'Oda yok' });
      if (hostOf(room)?.id !== session.playerId) return ack?.({ ok: false, error: 'Sadece oda sahibi oyuncu atabilir' });
      const target = room.players.find((p) => p.id === parsed.data.playerId && !p.kicked);
      if (!target) return ack?.({ ok: false, error: 'Oyuncu bulunamadı' });
      if (target.id === session.playerId) return ack?.({ ok: false, error: 'Kendini atamazsın' });

      const inGame = room.game && room.game.phase !== 'finished' && room.game.players.some((p) => p.id === target.id && !p.bankrupt);
      if (inGame) {
        const r = applyAction(room.game!, { type: 'kick', targetId: target.id });
        if (!r.ok) return ack?.({ ok: false, error: r.error });
        room.game = r.state;
      }
      target.kicked = true;
      target.connected = false;
      for (const s of await io.in(room.code).fetchSockets()) {
        if (s.data.playerId === target.id) {
          s.emit('room:kicked');
          s.disconnect(true);
        }
      }
      syncAuctionTimer(room);
      syncTurnTimer(room);
      touch(room);
      ack?.({ ok: true });
      broadcastRoom(room);
      if (room.game) broadcastGame(room);
    });

    socket.on('disconnect', () => {
      if (!session) return;
      const room = rooms.get(session.code);
      rooms.disconnect(session.code, session.playerId);
      if (!room) return;
      syncTurnTimer(room);
      touch(room);
      broadcastRoom(room);
      if (room.game) {
        room.game.version += 1;
        broadcastGame(room);
      }
    });
  });

  return { httpServer, io, rooms, flush: () => store?.flush() };
}
