import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

let url: string;
const app = createApp();
const sockets: Socket[] = [];

beforeAll(async () => {
  await new Promise<void>((resolve) => app.httpServer.listen(0, resolve));
  url = `http://localhost:${(app.httpServer.address() as AddressInfo).port}`;
});

afterAll(async () => {
  sockets.forEach((s) => s.close());
  await app.io.close();
});

function client(): Socket {
  const s = connect(url, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  return s;
}

const emit = <T>(s: Socket, event: string, payload: unknown) =>
  new Promise<T>((resolve) => s.emit(event, payload, resolve));

const nextEvent = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));

describe('oda ve sohbet', () => {
  it('iki oyuncu aynı odaya girip mesajlaşır', async () => {
    const a = client();
    const b = client();

    const created = await emit<{ ok: boolean; playerId: string }>(a, 'room:join', {
      name: 'Ayşe',
      token: 'token-ayse-0001',
    });
    expect(created.ok).toBe(true);
    const code = app.rooms.codes()[0]!;

    const joined = await emit<{ ok: boolean }>(b, 'room:join', { code, name: 'Can', token: 'token-can-00002' });
    expect(joined.ok).toBe(true);

    const received = nextEvent<{ from: string; text: string }>(b, 'chat:message');
    await emit(a, 'chat:send', { text: 'Merhaba!' });
    expect(await received).toMatchObject({ from: 'Ayşe', text: 'Merhaba!' });
  });

  it('olmayan odaya girilemez', async () => {
    const r = await emit<{ ok: boolean; error?: string }>(client(), 'room:join', {
      code: 'YOKYOK',
      name: 'Deniz',
      token: 'token-deniz-003',
    });
    expect(r.ok).toBe(false);
  });

  it('aynı token ile yeniden bağlanan oyuncu aynı kimliği alır', async () => {
    const first = client();
    const a = await emit<{ ok: boolean; playerId: string }>(first, 'room:join', {
      name: 'Ece',
      token: 'token-ece-00004',
    });
    const code = app.rooms.codes().at(-1)!;
    first.close();
    const second = client();
    const b = await emit<{ ok: boolean; playerId: string }>(second, 'room:join', {
      code,
      name: 'Ece',
      token: 'token-ece-00004',
    });
    expect(b.playerId).toBe(a.playerId);
    expect(app.rooms.get(code)!.players).toHaveLength(1);
  });

  it('geçersiz veri reddedilir', async () => {
    const r = await emit<{ ok: boolean }>(client(), 'room:join', { name: '', token: 'x' });
    expect(r.ok).toBe(false);
  });
});
