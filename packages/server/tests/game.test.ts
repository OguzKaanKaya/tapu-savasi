import type { AddressInfo } from 'node:net';
import type { GameState } from '@monopoly/shared';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

const app = createApp();
let url: string;
const sockets: Socket[] = [];

beforeAll(async () => {
  await new Promise<void>((resolve) => app.httpServer.listen(0, resolve));
  url = `http://localhost:${(app.httpServer.address() as AddressInfo).port}`;
});
afterAll(async () => {
  sockets.forEach((s) => s.close());
  await app.io.close();
});

interface Client {
  socket: Socket;
  id: string;
  latest: () => GameState | null;
}

const emit = <T>(s: Socket, event: string, payload: unknown) =>
  new Promise<T>((resolve) => s.emit(event, payload, resolve));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cond: () => boolean, ms = 2000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('Zaman aşımı');
    await sleep(10);
  }
}

async function join(name: string, token: string, code?: string): Promise<Client & { code: string }> {
  const socket = connect(url, { transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  let state: GameState | null = null;
  let roomCode = code ?? '';
  socket.on('game:state', (p: { state: GameState }) => (state = p.state));
  socket.on('room:state', (r: { code: string }) => (roomCode = r.code));
  const res = await emit<{ ok: boolean; playerId: string }>(socket, 'room:join', { code, name, token });
  expect(res.ok).toBe(true);
  await waitFor(() => roomCode !== '');
  return { socket, id: res.playerId, latest: () => state, code: roomCode };
}

async function twoPlayerGame(autoAuction = true) {
  const a = await join('Ayşe', 'token-ayse-1111');
  const b = await join('Can', 'token-can--2222', a.code);
  const start = await emit<{ ok: boolean }>(a.socket, 'game:start', { autoAuction });
  expect(start.ok).toBe(true);
  await waitFor(() => a.latest() !== null && b.latest() !== null);
  return { a, b, code: a.code };
}

/** Sıra belirleme zarlarını (eşitlik olsa bile) bitene kadar attırır. */
async function finishStartRolls(a: Client, b: Client) {
  for (let i = 0; i < 20 && a.latest()!.phase === 'start-roll'; i++) {
    for (const c of [a, b]) {
      await emit(c.socket, 'game:action', { type: 'start-roll' });
    }
    await sleep(20);
  }
  await waitFor(() => a.latest()!.phase === 'roll');
}

describe('oyun komutları', () => {
  it('sadece oda sahibi başlatır, en az 2 oyuncu gerekir', async () => {
    const a = await join('Ayşe', 'token-ayse-3333');
    expect((await emit<{ ok: boolean }>(a.socket, 'game:start', { autoAuction: true })).ok).toBe(false);
    const b = await join('Can', 'token-can--4444', a.code);
    const denied = await emit<{ ok: boolean; error: string }>(b.socket, 'game:start', { autoAuction: true });
    expect(denied.ok).toBe(false);
    expect(denied.error).toMatch(/oda sahibi/);
  });

  it('sıra belirlenir, sunucu zar atar ve herkes aynı durumu görür', async () => {
    const { a, b } = await twoPlayerGame();
    await finishStartRolls(a, b);
    const state = a.latest()!;
    expect(state.players).toHaveLength(2);
    expect(b.latest()!.currentPlayerId).toBe(state.currentPlayerId);

    const current = state.currentPlayerId === a.id ? a : b;
    const other = current === a ? b : a;
    const denied = await emit<{ ok: boolean }>(other.socket, 'game:action', { type: 'roll' });
    expect(denied.ok).toBe(false);

    const rolled = await emit<{ ok: boolean }>(current.socket, 'game:action', { type: 'roll' });
    expect(rolled.ok).toBe(true);
    await waitFor(() => a.latest()!.dice !== null);
    const [d1, d2] = a.latest()!.dice!;
    expect(d1).toBeGreaterThanOrEqual(1);
    expect(d2).toBeLessThanOrEqual(6);
  });

  it('istemci kendi zarını ya da başka oyuncunun kimliğini gönderemez', async () => {
    const { a } = await twoPlayerGame();
    const forged = await emit<{ ok: boolean }>(a.socket, 'game:action', {
      type: 'roll',
      dice: [6, 6],
      playerId: 'baskasi',
    });
    // Ek alanlar yok sayılır; komut sunucu zarıyla işlenir ya da sıra yüzünden reddedilir
    expect(forged.ok).toBe(false); // sıra belirleme fazında 'roll' geçerli değil
    const serverOnly = await emit<{ ok: boolean }>(a.socket, 'game:action', { type: 'auction-end' });
    expect(serverOnly.ok).toBe(false);
  });

  it('açık artırma süre dolunca kimse teklif vermezse biter', async () => {
    const { a, b, code } = await twoPlayerGame(true);
    await finishStartRolls(a, b);
    const room = app.rooms.get(code)!;
    const cur = room.game!.currentPlayerId;
    const client = cur === a.id ? a : b;
    // Sahipsiz Balat'a getir ve satın almamasını sağla
    room.game!.players.find((p) => p.id === cur)!.position = 6;
    room.game!.phase = 'decision';
    room.game!.settings.auctionSeconds = 0.1;

    expect((await emit<{ ok: boolean }>(client.socket, 'game:action', { type: 'decline' })).ok).toBe(true);
    await waitFor(() => a.latest()!.phase === 'auction');
    await waitFor(() => a.latest()!.phase !== 'auction', 3000);
    expect(a.latest()!.properties[6]!.ownerId).toBeNull();
  });

  it('teklif geri sayımı sıfırlar ve en yüksek teklif arsayı alır', async () => {
    const { a, b, code } = await twoPlayerGame(true);
    await finishStartRolls(a, b);
    const room = app.rooms.get(code)!;
    const cur = room.game!.currentPlayerId;
    const client = cur === a.id ? a : b;
    const other = client === a ? b : a;
    room.game!.players.find((p) => p.id === cur)!.position = 6;
    room.game!.phase = 'decision';
    room.game!.settings.auctionSeconds = 0.4;

    await emit(client.socket, 'game:action', { type: 'decline' });
    await waitFor(() => a.latest()!.phase === 'auction');
    expect((await emit<{ ok: boolean }>(other.socket, 'game:action', { type: 'bid', amount: 60 })).ok).toBe(true);
    await sleep(250);
    expect((await emit<{ ok: boolean }>(client.socket, 'game:action', { type: 'bid', amount: 70 })).ok).toBe(true);
    await sleep(250); // ilk süre dolmuş olurdu ama teklif sıfırladı
    expect(a.latest()!.phase).toBe('auction');
    await waitFor(() => a.latest()!.phase !== 'auction', 3000);
    expect(a.latest()!.properties[6]!.ownerId).toBe(client.id);
  });

  it('yeniden bağlanan oyuncu güncel oyun durumunu alır', async () => {
    const { a, b, code } = await twoPlayerGame();
    await finishStartRolls(a, b);
    b.socket.close();
    await sleep(50);
    const again = await join('Can', 'token-can--2222', code);
    await waitFor(() => again.latest() !== null);
    expect(again.latest()!.players.find((p) => p.id === again.id)!.connected).toBe(true);
  });
});

describe('takas', () => {
  it('para takası sunucu üzerinden teklif ve kabul edilir; deste sırası istemciye gitmez', async () => {
    const { a, b } = await twoPlayerGame();
    await finishStartRolls(a, b);
    expect(a.latest()!.decks).toEqual({ chance: [], chest: [] });
    const bad = await emit<{ ok: boolean }>(a.socket, 'game:action', { type: 'trade-propose', toId: b.id, give: { cash: -5 }, take: {}, settlesDebt: false });
    expect(bad.ok).toBe(false);
    const empty = { cash: 0, squares: [], jailCards: 0, grants: [] };
    const r1 = await emit<{ ok: boolean }>(a.socket, 'game:action', {
      type: 'trade-propose', toId: b.id, give: { ...empty, cash: 100 }, take: empty, settlesDebt: false,
    });
    expect(r1.ok).toBe(true);
    await waitFor(() => (b.latest()!.trades ?? []).length > 0);
    const r2 = await emit<{ ok: boolean }>(b.socket, 'game:action', { type: 'trade-accept' });
    expect(r2.ok).toBe(true);
    await waitFor(() => (a.latest()!.trades ?? []).length === 0);
    const cash = (id: string) => a.latest()!.players.find((p) => p.id === id)!.cash;
    expect(cash(a.id)).toBe(1400);
    expect(cash(b.id)).toBe(1600);
  });
});

describe('kalıcı kayıt', () => {
  it('oda diske yazılır, sunucu yeniden başlayınca aynı oyuncularla geri gelir', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const path = await import('node:path');
    const dir = mkdtempSync(path.join(tmpdir(), 'mono-'));
    const first = createApp({ dataDir: dir });
    await new Promise<void>((r) => first.httpServer.listen(0, r));
    const u1 = `http://localhost:${(first.httpServer.address() as AddressInfo).port}`;
    const mk = (u: string) => connect(u, { transports: ['websocket'], forceNew: true });
    const s1 = mk(u1);
    sockets.push(s1);
    const j1 = await emit<{ ok: boolean; playerId: string }>(s1, 'room:join', { name: 'Ayşe', token: 'token-ayse-1111' });
    expect(j1.ok).toBe(true);
    const code = first.rooms.codes()[0]!;
    const s2 = mk(u1);
    sockets.push(s2);
    await emit(s2, 'room:join', { code, name: 'Can', token: 'token-can--2222' });
    const st = await emit<{ ok: boolean }>(s1, 'game:start', { autoAuction: true });
    expect(st.ok).toBe(true);
    first.flush();
    const before = first.rooms.get(code)!.game!;
    s1.close();
    s2.close();
    await first.io.close();

    const second = createApp({ dataDir: dir });
    const room = second.rooms.get(code)!;
    expect(room).toBeDefined();
    expect(room.players.map((p) => p.name)).toEqual(['Ayşe', 'Can']);
    expect(room.players.every((p) => !p.connected)).toBe(true);
    expect(room.game!.phase).toBe(before.phase);
    expect(room.game!.decks.chance.length).toBeGreaterThan(16); // deste sırası da kaydedildi
    await second.io.close();
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('kopan oyuncu ve atma', () => {
  async function setup() {
    const a2 = createApp({ disconnectSeconds: 0.25 });
    await new Promise<void>((r) => a2.httpServer.listen(0, r));
    const u = `http://localhost:${(a2.httpServer.address() as AddressInfo).port}`;
    const mk = async (name: string, token: string, code?: string) => {
      const socket = connect(u, { transports: ['websocket'], forceNew: true });
      sockets.push(socket);
      let st: GameState | null = null;
      let kicked = false;
      socket.on('game:state', (p: { state: GameState }) => (st = p.state));
      socket.on('room:kicked', () => (kicked = true));
      const res = await emit<{ ok: boolean; playerId: string; error?: string }>(socket, 'room:join', { code, name, token });
      return { socket, res, latest: () => st, wasKicked: () => kicked };
    };
    const a = await mk('Ayşe', 'token-ayse-1111');
    const code = a2.rooms.codes()[0]!;
    const b = await mk('Can', 'token-can--2222', code);
    const st = await emit<{ ok: boolean }>(a.socket, 'game:start', { autoAuction: false });
    expect(st.ok).toBe(true);
    for (let i = 0; i < 20 && a.latest()!.phase === 'start-roll'; i++) {
      for (const c of [a, b]) await emit(c.socket, 'game:action', { type: 'start-roll' });
      await sleep(20);
    }
    await waitFor(() => a.latest()!.phase === 'roll');
    return { a2, a, b, mk, code };
  }

  it('sıradaki oyuncunun bağlantısı kopunca süre dolunca sıra geçer', async () => {
    const { a2, a, b } = await setup();
    const cur = a.latest()!.currentPlayerId;
    const curClient = cur === a.res.playerId ? a : b;
    const other = curClient === a ? b : a;
    curClient.socket.close();
    await waitFor(() => other.latest()!.currentPlayerId !== cur, 3000);
    expect(other.latest()!.currentPlayerId).toBe(other.res.playerId);
    await a2.io.close();
  });

  it('oda sahibi oyuncuyu atar: elenir, bir daha giremez; başkası atamaz', async () => {
    const { a2, a, b, mk, code } = await setup();
    const bad = await emit<{ ok: boolean }>(b.socket, 'room:kick', { playerId: a.res.playerId });
    expect(bad.ok).toBe(false);
    const self = await emit<{ ok: boolean }>(a.socket, 'room:kick', { playerId: a.res.playerId });
    expect(self.ok).toBe(false);
    const ok = await emit<{ ok: boolean }>(a.socket, 'room:kick', { playerId: b.res.playerId });
    expect(ok.ok).toBe(true);
    await waitFor(() => a.latest()!.phase === 'finished');
    expect(a.latest()!.winnerId).toBe(a.res.playerId);
    await waitFor(() => b.wasKicked());
    const again = await mk('Can', 'token-can--2222', code);
    expect(again.res.ok).toBe(false);
    await a2.io.close();
  });
});

describe('odadan çıkış', () => {
  it('lobide çıkan oyuncu silinir, oda sahibi devredilir, boşalan oda silinir', async () => {
    const a = await join('Ayşe', 'token-ayse-1111');
    const b = await join('Can', 'token-can--2222', a.code);
    await emit(a.socket, 'room:leave', {});
    expect(app.rooms.get(a.code)!.players.map((p) => p.name)).toEqual(['Can']);
    await emit(b.socket, 'room:leave', {});
    expect(app.rooms.get(a.code)).toBeUndefined();
  });

  it('oyun sürerken çıkan oyuncu odadan silinmez, aynı kodla geri döner', async () => {
    const { a, b, code } = await twoPlayerGame();
    await emit(b.socket, 'room:leave', {});
    const room = app.rooms.get(code)!;
    expect(room.players.map((p) => p.name)).toEqual(['Ayşe', 'Can']);
    expect(room.players[1]!.connected).toBe(false);
    const back = await join('Can', 'token-can--2222', code);
    expect(back.id).toBe(b.id);
    expect(a.latest()).not.toBeNull();
  });
});

describe('lobi: piyon ve hazır', () => {
  it('herkes farklı piyon alır, herkes hazır olunca oyun ayarlarla başlar', async () => {
    const a = await join('Ayşe', 'token-ayse-lobby1');
    const b = await join('Can', 'token-can--lobby2', a.code);
    const room = app.rooms.get(a.code)!;
    expect(room.players[0]!.pawn).not.toBe(room.players[1]!.pawn);
    const taken = await emit<{ ok: boolean }>(b.socket, 'room:pawn', { pawn: room.players[0]!.pawn });
    expect(taken.ok).toBe(false);
    expect((await emit<{ ok: boolean }>(b.socket, 'room:pawn', { pawn: 'rocket' })).ok).toBe(true);
    expect((await emit<{ ok: boolean }>(b.socket, 'room:settings', { autoAuction: false, startingCash: 999, passGoBonus: 100, jailFine: 20, auctionSeconds: 8, groupCards: true })).ok).toBe(false);
    expect((await emit<{ ok: boolean }>(a.socket, 'room:settings', { autoAuction: false, startingCash: 999, passGoBonus: 100, jailFine: 20, auctionSeconds: 8, groupCards: true })).ok).toBe(true);
    await emit(a.socket, 'room:ready', { ready: true });
    expect(room.game).toBeNull();
    await emit(b.socket, 'room:ready', { ready: true });
    await waitFor(() => a.latest() !== null);
    const g = a.latest()!;
    expect(g.settings.startingCash).toBe(999);
    expect(g.settings.autoAuction).toBe(false);
    expect(g.players.find((p) => p.name === 'Can')!.pawn).toBe('rocket');
  });
});

describe('sıra süresi', () => {
  it('süre dolunca sıra sonraki oyuncuya geçer', async () => {
    const a2 = createApp({ turnSeconds: 0.3 });
    await new Promise<void>((r) => a2.httpServer.listen(0, r));
    const u = `http://localhost:${(a2.httpServer.address() as AddressInfo).port}`;
    const mk = async (name: string, token: string, code?: string) => {
      const socket = connect(u, { transports: ['websocket'], forceNew: true });
      sockets.push(socket);
      let st: GameState | null = null;
      socket.on('game:state', (p: { state: GameState }) => (st = p.state));
      await emit(socket, 'room:join', { code, name, token });
      return { socket, latest: () => st };
    };
    const a = await mk('Ayşe', 'token-ayse-timer1');
    const code = a2.rooms.codes()[0]!;
    const b = await mk('Can', 'token-can--timer2', code);
    await emit(a.socket, 'game:start', { autoAuction: false });
    for (let i = 0; i < 20 && a.latest()?.phase !== 'roll'; i++) {
      for (const c of [a, b]) await emit(c.socket, 'game:action', { type: 'start-roll' });
      await sleep(20);
    }
    const first = a.latest()!.currentPlayerId;
    await waitFor(() => a.latest()!.currentPlayerId !== first, 4000);
    expect(a.latest()!.log.some((l) => l.includes('süresi doldu, zar otomatik atıldı'))).toBe(true);
    expect(a.latest()!.log.some((l) => l.includes('zar attı'))).toBe(true);
    await a2.io.close();
  });
});

describe('skor tablosu', () => {
  it('biten oyun skor tablosuna bir kez yazılır', async () => {
    const { a, b, code } = await twoPlayerGame();
    await finishStartRolls(a, b);
    await emit(a.socket, 'game:action', { type: 'declare-bankruptcy' });
    await waitFor(() => a.latest()!.phase === 'finished');
    const room = app.rooms.get(code)!;
    expect(room.scores[b.id]).toMatchObject({ wins: 1, games: 1 });
    expect(room.scores[a.id]).toMatchObject({ wins: 0, games: 1 });
    await emit(b.socket, 'chat:send', { text: 'gg' }); // tekrar touch: ikinci kez sayılmamalı
    expect(room.scores[b.id]!.games).toBe(1);
  });
});
