import type { GameState } from '@monopoly/shared';
import { useCallback, useEffect, useState } from 'react';
import type { ClientAction } from './legal';
import { getToken, socket } from './socket';

export interface RoomPlayer {
  id: string;
  name: string;
  color: string;
  connected: boolean;
  pawn: string;
  ready: boolean;
}

export interface LobbySettings {
  autoAuction: boolean;
  startingCash: number;
  passGoBonus: number;
  jailFine: number;
  auctionSeconds: number;
  groupCards: boolean;
}
export interface ChatMessage {
  id: number;
  from: string;
  text: string;
  at: number;
}
export interface RoomState {
  code: string;
  hostId: string | null;
  players: RoomPlayer[];
  chat: ChatMessage[];
  settings: LobbySettings;
  scores?: ScoreRow[];
}

export interface ScoreRow {
  id: string;
  name: string;
  color: string;
  pawn: string;
  wins: number;
  games: number;
}

type Ack<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const ROOM_KEY = 'monopoly:room';
export interface StartSettings {
  autoAuction: boolean;
  startingCash?: number;
  passGoBonus?: number;
  jailFine?: number;
  auctionSeconds?: number;
}

export const LAST_KEY = 'monopoly:last';

function readSaved(): { code: string; name: string } | null {
  try {
    const raw = sessionStorage.getItem(ROOM_KEY);
    return raw ? (JSON.parse(raw) as { code: string; name: string }) : null;
  } catch {
    return null;
  }
}

function writeSaved(code: string, name: string) {
  try {
    sessionStorage.setItem(ROOM_KEY, JSON.stringify({ code, name }));
  } catch {
    /* önemli değil */
  }
}

function ensureConnected(): Promise<void> {
  return new Promise((resolve) => {
    if (socket.connected) return resolve();
    socket.once('connect', () => resolve());
    socket.connect();
  });
}

async function emitJoin(code: string | null, name: string): Promise<Ack<{ playerId: string }>> {
  await ensureConnected();
  return new Promise((resolve) =>
    socket.emit('room:join', { code: code || undefined, name, token: getToken() }, resolve),
  );
}

/** Soket bağlantısı, oda ve oyun durumu tek yerde. */
export function useConnection() {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [auctionEndsAt, setAuctionEndsAt] = useState<number | null>(null);
  const [turnSkipEndsAt, setTurnSkipEndsAt] = useState<number | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((n) => (n === msg ? '' : n)), 3500);
  }, []);

  useEffect(() => {
    const onRoom = (r: RoomState) => {
      setRoom(r);
      writeSaved(r.code, readSaved()?.name ?? '');
    };
    const onGame = (p: { state: GameState | null; auctionEndsAt: number | null; turnSkipEndsAt?: number | null }) => {
      setGame(p.state);
      setAuctionEndsAt(p.auctionEndsAt);
      setTurnSkipEndsAt(p.turnSkipEndsAt ?? null);
    };
    const onChat = (m: ChatMessage) => setRoom((r) => (r ? { ...r, chat: [...r.chat, m] } : r));
    // Bağlantı koptuktan sonra aynı token ile odaya otomatik geri dön
    const onConnect = () => {
      const saved = readSaved();
      if (!saved) return;
      void emitJoin(saved.code, saved.name).then((res) => {
        if (res.ok) setMe(res.playerId);
      });
    };
    const onKicked = () => {
      try {
        sessionStorage.removeItem(ROOM_KEY);
      } catch {
        /* önemli değil */
      }
      setRoom(null);
      setGame(null);
      setMe(null);
      flash('Oda sahibi seni odadan attı.');
    };
    socket.on('room:kicked', onKicked);
    socket.on('room:state', onRoom);
    socket.on('game:state', onGame);
    socket.on('chat:message', onChat);
    socket.on('connect', onConnect);
    if (readSaved() && !socket.connected) socket.connect();
    return () => {
      socket.off('room:kicked', onKicked);
      socket.off('room:state', onRoom);
      socket.off('game:state', onGame);
      socket.off('chat:message', onChat);
      socket.off('connect', onConnect);
    };
  }, [flash]);

  const join = useCallback(async (code: string | null, name: string): Promise<string | null> => {
    const res = await emitJoin(code, name);
    if (!res.ok) return res.error;
    writeSaved(code ?? '', name);
    setMe(res.playerId);
    return null;
  }, []);

  // Oda kodu odadan gelince oturumdaki kaydı güncelle (ad korunur)
  useEffect(() => {
    if (room) {
      const saved = readSaved();
      writeSaved(room.code, saved?.name ?? room.players.find((p) => p.id === me)?.name ?? '');
    }
  }, [room?.code, me]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Ana menüye dön: odadan çık, kayıtlı oda bilgisini sil. */
  const leave = useCallback(() => {
    const code = room?.code;
    if (code) {
      try {
        localStorage.setItem(LAST_KEY, JSON.stringify({ code, at: Date.now() }));
      } catch {
        /* önemli değil */
      }
    }
    socket.emit('room:leave', {}, () => undefined);
    try {
      sessionStorage.removeItem(ROOM_KEY);
    } catch {
      /* önemli değil */
    }
    setRoom(null);
    setGame(null);
    setMe(null);
    if (location.search) history.replaceState(null, '', location.pathname);
  }, [room?.code]);

  // Tarayıcının geri tuşu (telefonda geri hareketi) ana menüye döner
  useEffect(() => {
    if (!room) return;
    history.pushState({ room: true }, '');
    const onPop = () => leave();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [!!room]); // eslint-disable-line react-hooks/exhaustive-deps

  const emitAck = useCallback(
    (event: string, payload: unknown) => {
      socket.emit(event, payload, (res: Ack) => {
        if (!res.ok) flash(res.error);
      });
    },
    [flash],
  );

  return {
    room,
    game,
    auctionEndsAt,
    turnSkipEndsAt,
    me,
    notice,
    join,
    act: (action: ClientAction) => emitAck('game:action', action),
    startGame: (settings: StartSettings) => emitAck('game:start', settings),
    sendChat: (text: string) => emitAck('chat:send', { text }),
    leave,
    setPawn: (pawn: string) => emitAck('room:pawn', { pawn }),
    setReady: (ready: boolean) => emitAck('room:ready', { ready }),
    setSettings: (s: LobbySettings) => emitAck('room:settings', s),
    resetRoom: () => emitAck('room:reset', {}),
    kick: (playerId: string) => emitAck('room:kick', { playerId }),
  };
}

export type Connection = ReturnType<typeof useConnection>;
