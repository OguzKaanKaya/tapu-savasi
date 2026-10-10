import { randomInt } from 'node:crypto';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAction, createGame } from '@monopoly/shared';
import express from 'express';
import { Server } from 'socket.io';
import { z } from 'zod';
import { clientActionSchema, toEngineAction } from './actions';
import { Persistence } from './persistence';
import { RoomStore, type Room } from './rooms';

const joinSchema = z.object({
  code: z.string().trim().min(1).max(12).optional(),
  name: z.string().trim().min(1).max(20),
  token: z.string().min(8).max(100),
});
const chatSchema = z.object({ text: z.string().trim().min(1).max(300) });
const startSchema = z.object({ autoAuction: z.boolean() });

type Ack = (r: unknown) => void;

/** Token'dan kalıcı oyuncu kimliği türet (token'ı sunucuda saklamamak için). */
const idFromToken = (token: string) => createHash('sha256').update(token).digest('hex').slice(0, 16);

const publicRoom = (room: Room) => ({
  code: room.code,
  hostId: room.players[0]?.id ?? null,
  players: room.players.map((p) => ({ id: p.id, name: p.name, color: p.color, connected: p.connected })),
  chat: room.chat,
});

// Kart destesi sırası gizli kalır: istemciye boş gönderilir.
const publicGame = (room: Room) => ({
  state: room.game ? { ...room.game, decks: { chance: [], chest: [] } } : room.game,
  auctionEndsAt: room.auctionEndsAt,
});

export interface AppOptions {
  /** Doluysa odalar bu klasöre kaydedilir ve açılışta geri yüklenir. */
  dataDir?: string;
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
      touch(room);
      broadcastGame(room);
    }, ms);
    room.auctionTimer.unref?.();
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
      ack?.({ ok: true, playerId });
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
      if (room.players[0]?.id !== session.playerId) return ack?.({ ok: false, error: 'Oyunu sadece oda sahibi başlatır' });
      if (room.game && room.game.phase !== 'finished') return ack?.({ ok: false, error: 'Oyun zaten başladı' });
      const here = room.players.filter((p) => p.connected);
      if (here.length < 2) return ack?.({ ok: false, error: 'En az 2 oyuncu gerekli' });

      room.game = createGame(
        room.code,
        session.playerId,
        here.map((p) => ({ id: p.id, name: p.name, color: p.color })),
        { autoAuction: parsed.data.autoAuction },
        () => randomInt(0, 2 ** 30) / 2 ** 30,
      );
      syncAuctionTimer(room);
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

      const result = applyAction(room.game, toEngineAction(parsed.data, session.playerId));
      if (!result.ok) return ack?.({ ok: false, error: result.error });
      room.game = result.state;
      syncAuctionTimer(room);
      touch(room);
      ack?.({ ok: true });
      broadcastGame(room);
    });

    socket.on('disconnect', () => {
      if (!session) return;
      const room = rooms.get(session.code);
      rooms.disconnect(session.code, session.playerId);
      if (!room) return;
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
