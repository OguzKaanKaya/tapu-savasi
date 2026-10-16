import { CARDS } from '../src/cards';
import { describe, expect, it } from 'vitest';
import {
  applyAction,
  computeRent,
  createGame,
  type Action,
  type GameState,
} from '../src';

const players = [
  { id: 'a', name: 'Ayşe', color: 'red' },
  { id: 'b', name: 'Can', color: 'blue' },
  { id: 'c', name: 'Deniz', color: 'green' },
];

function ok(state: GameState, action: Action): GameState {
  const r = applyAction(state, action);
  if (!r.ok) throw new Error(`${action.type}: ${r.error}`);
  return r.state;
}

function fails(state: GameState, action: Action): string {
  const r = applyAction(state, action);
  if (r.ok) throw new Error(`${action.type} başarılı olmamalıydı`);
  return r.error;
}

/** Sıra belirleme zarlarını atıp oyunu başlatır: a, b, c sırasıyla (a 12, b 8, c 3). */
function started(settings = {}): GameState {
  let s = createGame('TEST', 'a', players, settings);
  s = ok(s, { type: 'start-roll', playerId: 'a', dice: [6, 6] });
  s = ok(s, { type: 'start-roll', playerId: 'b', dice: [4, 4] });
  s = ok(s, { type: 'start-roll', playerId: 'c', dice: [1, 2] });
  return s;
}

/** Kira borcu açıldıysa öder. */
const pay = (s: GameState): GameState =>
  s.phase === 'debt' && s.debts[0] ? ok(s, { type: 'pay-debt', playerId: s.debts[0].debtorId }) : s;
const cashOf = (s: GameState, id: string) => s.players.find((p) => p.id === id)!.cash;
const posOf = (s: GameState, id: string) => s.players.find((p) => p.id === id)!.position;
const give = (s: GameState, id: string, sq: number) => {
  s.properties[sq]!.ownerId = id;
};

describe('kurulum ve sıra belirleme', () => {
  it('oyuncu sayısı 2-6 olmalı', () => {
    expect(() => createGame('X', 'a', [players[0]!])).toThrow();
  });

  it('en yüksek zar ilk başlar, sıra azalan düzende', () => {
    let s = createGame('T', 'a', players);
    s = ok(s, { type: 'start-roll', playerId: 'c', dice: [5, 5] });
    s = ok(s, { type: 'start-roll', playerId: 'a', dice: [1, 2] });
    s = ok(s, { type: 'start-roll', playerId: 'b', dice: [3, 3] });
    expect(s.phase).toBe('roll');
    expect(s.players.map((p) => p.id)).toEqual(['c', 'b', 'a']);
    expect(s.currentPlayerId).toBe('c');
  });

  it('eşit atanlar kendi aralarında tekrar atar', () => {
    let s = createGame('T', 'a', players);
    s = ok(s, { type: 'start-roll', playerId: 'a', dice: [3, 4] });
    s = ok(s, { type: 'start-roll', playerId: 'b', dice: [2, 5] });
    s = ok(s, { type: 'start-roll', playerId: 'c', dice: [1, 1] });
    expect(s.phase).toBe('start-roll');
    // c artık atmamalı
    expect(fails(s, { type: 'start-roll', playerId: 'c', dice: [6, 6] })).toMatch(/gerekmiyor/);
    s = ok(s, { type: 'start-roll', playerId: 'a', dice: [6, 6] });
    s = ok(s, { type: 'start-roll', playerId: 'b', dice: [1, 3] });
    expect(s.players.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('aynı oyuncu iki kez atamaz', () => {
    let s = createGame('T', 'a', players);
    s = ok(s, { type: 'start-roll', playerId: 'a', dice: [3, 4] });
    expect(fails(s, { type: 'start-roll', playerId: 'a', dice: [3, 4] })).toMatch(/Zaten/);
  });
});

describe('hareket', () => {
  it('Başlangıç\'tan geçince 200 alır', () => {
    let s = started();
    s.players[0]!.position = 38;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 2] });
    expect(posOf(s, 'a')).toBe(1);
    expect(cashOf(s, 'a')).toBe(1700);
    expect(s.phase).toBe('decision');
  });

  it('tam Başlangıç üzerine gelince de 200 alır', () => {
    let s = started();
    s.players[0]!.position = 36;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 3] });
    expect(posOf(s, 'a')).toBe(0);
    expect(cashOf(s, 'a')).toBe(1700);
  });

  it('sırası olmayan zar atamaz', () => {
    const s = started();
    expect(fails(s, { type: 'roll', playerId: 'b', dice: [1, 2] })).toMatch(/Sıra/);
  });

  it('çift atınca tekrar atar, çiftsizse tur biter', () => {
    let s = started();
    s = ok(s, { type: 'roll', playerId: 'a', dice: [2, 2] }); // kare 4 vergi
    expect(s.phase).toBe('roll');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 3] }); // kare 8 arsa
    expect(s.phase).toBe('decision');
  });

  it('üçüncü çiftte hareket etmeden hapse gider', () => {
    let s = started();
    s.doublesCount = 2;
    s.players[0]!.position = 4;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [3, 3] });
    const a = s.players[0]!;
    expect(a.inJail).toBe(true);
    expect(a.position).toBe(10);
    expect(s.phase).toBe('end-turn');
  });

  it('Hapse Git karesi hapse yollar ve çift olsa bile tur biter', () => {
    let s = started();
    s.players[0]!.position = 28;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(s.players[0]!.inJail).toBe(true);
    expect(s.phase).toBe('end-turn');
  });

  it('end-turn sırayı sonrakine geçirir', () => {
    let s = started();
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 3] }); // vergi karesi 4
    expect(cashOf(s, 'a')).toBe(1300);
    s = ok(s, { type: 'end-turn', playerId: 'a' });
    expect(s.currentPlayerId).toBe('b');
    expect(s.phase).toBe('roll');
  });
});

describe('satın alma, kira, açık artırma', () => {
  it('arsa satın alınır', () => {
    let s = started();
    s.players[0]!.position = 4;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // kare 6
    expect(s.phase).toBe('decision');
    s = ok(s, { type: 'buy', playerId: 'a' });
    expect(s.properties[6]!.ownerId).toBe('a');
    expect(cashOf(s, 'a')).toBe(1400);
  });

  it('başkasının arsasında kira öder', () => {
    let s = started();
    give(s, 'b', 6);
    s.players[0]!.position = 4;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    s = pay(s);
    expect(posOf(s, 'a')).toBe(6);
    expect(cashOf(s, 'a')).toBe(1494);
    expect(cashOf(s, 'b')).toBe(1506);
  });

  it('ipotekli arsada kira alınmaz', () => {
    let s = started();
    give(s, 'b', 6);
    s.properties[6]!.mortgaged = true;
    s.players[0]!.position = 4;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(cashOf(s, 'a')).toBe(1500);
  });

  it('renk grubunun tamamı varsa evsiz kira 2 katı', () => {
    const s = started();
    give(s, 'b', 6);
    expect(computeRent(s, 6)).toBe(6);
    give(s, 'b', 8);
    give(s, 'b', 9);
    expect(computeRent(s, 6)).toBe(12);
  });

  it('istasyon kirası sayıya göre artar', () => {
    const s = started();
    give(s, 'b', 5);
    expect(computeRent(s, 5)).toBe(25);
    give(s, 'b', 15);
    expect(computeRent(s, 5)).toBe(50);
    give(s, 'b', 25);
    give(s, 'b', 35);
    expect(computeRent(s, 5)).toBe(200);
  });

  it('şirket kirası zar toplamının 4 ve 10 katı', () => {
    const s = started();
    s.dice = [4, 5];
    give(s, 'b', 12);
    expect(computeRent(s, 12)).toBe(36);
    give(s, 'b', 28);
    expect(computeRent(s, 12)).toBe(90);
  });

  it('satın almayınca açık artırma yarı fiyattan başlar, en yüksek teklif kazanır', () => {
    let s = started();
    s.players[0]!.position = 4;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // Balat 100
    s = ok(s, { type: 'decline', playerId: 'a' });
    expect(s.phase).toBe('auction');
    expect(s.auction!.startBid).toBe(50);
    expect(fails(s, { type: 'bid', playerId: 'b', amount: 40 })).toMatch(/En az 50/);
    s = ok(s, { type: 'bid', playerId: 'b', amount: 50 });
    s = ok(s, { type: 'bid', playerId: 'c', amount: 80 });
    s = ok(s, { type: 'bid', playerId: 'b', amount: 90 });
    s = ok(s, { type: 'auction-end' });
    expect(s.properties[6]!.ownerId).toBe('b');
    expect(cashOf(s, 'b')).toBe(1410);
    expect(s.phase).toBe('roll'); // çift attığı için tekrar atar
  });

  it('açık artırma kapalıysa arsa sahipsiz kalır', () => {
    let s = started({ autoAuction: false });
    s.players[0]!.position = 4;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    s = ok(s, { type: 'decline', playerId: 'a' });
    expect(s.phase).toBe('roll');
    expect(s.properties[6]!.ownerId).toBeNull();
  });

  it('kimse teklif vermezse arsa sahipsiz kalır', () => {
    let s = started();
    s.players[0]!.position = 3;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 2] }); // kare 6 Balat
    s = ok(s, { type: 'decline', playerId: 'a' });
    s = ok(s, { type: 'auction-end' });
    expect(s.properties[6]!.ownerId).toBeNull();
    expect(s.phase).toBe('end-turn');
  });
});

describe('hapis', () => {
  function jailed(): GameState {
    const s = started();
    const a = s.players[0]!;
    a.inJail = true;
    a.position = 10;
    s.phase = 'jail';
    return s;
  }

  it('50 ödeyip çıkar, sonra zar atar', () => {
    let s = jailed();
    s = ok(s, { type: 'jail-pay', playerId: 'a' });
    expect(cashOf(s, 'a')).toBe(1450);
    expect(s.phase).toBe('roll');
    expect(s.players[0]!.inJail).toBe(false);
  });

  it('çift atarak çıkar, attığı kadar ilerler ve ek zar atmaz', () => {
    let s = jailed();
    s = ok(s, { type: 'jail-roll', playerId: 'a', dice: [2, 2] });
    expect(posOf(s, 'a')).toBe(14);
    expect(s.players[0]!.inJail).toBe(false);
    expect(s.phase).not.toBe('roll');
  });

  it('çift atamazsa hapiste kalır, üçüncü denemede 50 öder ve ilerler', () => {
    // Diğer oyuncuların turlarını atlayıp sırayı tekrar a'ya veren yardımcı
    const again = (st: GameState): GameState => {
      st = ok(st, { type: 'end-turn', playerId: 'a' });
      st.currentPlayerId = 'a';
      st.phase = 'jail';
      return st;
    };
    let s = jailed();
    s = ok(s, { type: 'jail-roll', playerId: 'a', dice: [1, 2] });
    expect(s.players[0]!.inJail).toBe(true);
    expect(s.phase).toBe('end-turn');
    s = again(s);
    s = ok(s, { type: 'jail-roll', playerId: 'a', dice: [1, 3] });
    s = again(s);
    s = ok(s, { type: 'jail-roll', playerId: 'a', dice: [2, 3] });
    const a = s.players.find((p) => p.id === 'a')!;
    expect(a.inJail).toBe(false);
    expect(a.position).toBe(15);
    expect(a.cash).toBe(1450);
  });

  it('hapisteki oyuncu kira alır', () => {
    let s = started();
    give(s, 'b', 6);
    s.players[1]!.inJail = true;
    s.players[0]!.position = 4;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    s = pay(s);
    expect(cashOf(s, 'b')).toBe(1506);
  });
});

describe('ev ve otel', () => {
  function monopolyState(): GameState {
    const s = started();
    for (const sq of [6, 8, 9]) give(s, 'a', sq);
    return s;
  }

  it('grubun tamamı yoksa ev yapılamaz', () => {
    const s = started();
    give(s, 'a', 6);
    expect(fails(s, { type: 'build-house', playerId: 'a', squareId: 6 })).toMatch(/tamamı/);
  });

  it('dengeli yapılır, bir arsaya tur başına 1 ev, farklı arsalara aynı turda ev yapılabilir', () => {
    let s = monopolyState();
    s = ok(s, { type: 'build-house', playerId: 'a', squareId: 6 });
    expect(fails(s, { type: 'build-house', playerId: 'a', squareId: 6 })).toMatch(/tur başına|dengeli/i);
    s = ok(s, { type: 'build-house', playerId: 'a', squareId: 8 });
    s = ok(s, { type: 'build-house', playerId: 'a', squareId: 9 });
    expect(cashOf(s, 'a')).toBe(1500 - 150);
    // Sonraki turda 6'ya ikinci ev
    s.builtThisTurn = [];
    s = ok(s, { type: 'build-house', playerId: 'a', squareId: 6 });
    expect(s.properties[6]!.houses).toBe(2);
  });

  it('dengesiz yapılamaz', () => {
    let s = monopolyState();
    s = ok(s, { type: 'build-house', playerId: 'a', squareId: 6 });
    s.builtThisTurn = [];
    expect(fails(s, { type: 'build-house', playerId: 'a', squareId: 6 })).toMatch(/dengeli/i);
  });

  it('4 evden sonra otel olur, ev kirası arsa kartından gelir', () => {
    let s = monopolyState();
    for (let i = 0; i < 5; i++) {
      for (const sq of [6, 8, 9]) s = ok(s, { type: 'build-house', playerId: 'a', squareId: sq });
      s.builtThisTurn = [];
    }
    expect(s.properties[6]!.houses).toBe(5);
    expect(computeRent(s, 6)).toBe(550);
    expect(fails(s, { type: 'build-house', playerId: 'a', squareId: 6 })).toMatch(/otel/);
  });

  it('evler yarı fiyata satılır ve dengeli sökülür, otel 4 eve iner', () => {
    let s = monopolyState();
    for (const sq of [6, 8, 9]) s.properties[sq]!.houses = 5;
    s = ok(s, { type: 'sell-house', playerId: 'a', squareId: 6 });
    expect(s.properties[6]!.houses).toBe(4);
    expect(cashOf(s, 'a')).toBe(1525);
    expect(fails(s, { type: 'sell-house', playerId: 'a', squareId: 6 })).toMatch(/dengeli/i);
  });

  it('sadece kendi sırada ev yapılır', () => {
    const s = monopolyState();
    s.currentPlayerId = 'b';
    expect(fails(s, { type: 'build-house', playerId: 'a', squareId: 6 })).toMatch(/sıran/);
  });
});

describe('ipotek', () => {
  it('ipotek değeri bankadan alınır, kaldırmak %10 faizlidir', () => {
    let s = started();
    give(s, 'a', 6);
    s = ok(s, { type: 'mortgage', playerId: 'a', squareId: 6 });
    expect(cashOf(s, 'a')).toBe(1550);
    s = ok(s, { type: 'unmortgage', playerId: 'a', squareId: 6 });
    expect(cashOf(s, 'a')).toBe(1495);
  });

  it('evli grupta ipotek edilemez', () => {
    let s = started();
    for (const sq of [6, 8, 9]) give(s, 'a', sq);
    s.properties[6]!.houses = 1;
    expect(fails(s, { type: 'mortgage', playerId: 'a', squareId: 8 })).toMatch(/ev/);
  });
});

describe('borç ve iflas', () => {
  function inDebt(creditor: string | null): GameState {
    const s = started();
    s.players[0]!.cash = 10;
    s.players[0]!.position = 4;
    if (creditor) {
      give(s, creditor, 6);
      s.properties[6]!.houses = 0;
    }
    return s;
  }

  it('parası yetmeyen vergi için borç fazına girer', () => {
    let s = started();
    s.players[0]!.cash = 100;
    s.players[0]!.position = 0;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 3] });
    expect(s.phase).toBe('debt');
    // 100'ü hemen öder, kalan 100 eksi bakiye olarak borç durur
    expect(cashOf(s, 'a')).toBe(-100);
    expect(s.debts[0]).toMatchObject({ debtorId: 'a', creditorId: null, amount: 100 });
  });

  it('ipotek edip borcu öder', () => {
    let s = started();
    give(s, 'a', 39);
    s.players[0]!.cash = 100;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 3] });
    expect(fails(s, { type: 'pay-debt', playerId: 'a' })).toMatch(/eksi/);
    s = ok(s, { type: 'mortgage', playerId: 'a', squareId: 39 }); // -100 + 200: borç kendiliğinden kapanır
    expect(s.phase).toBe('end-turn');
    expect(s.debts).toEqual([]);
    expect(cashOf(s, 'a')).toBe(100 + 200 - 200);
  });

  it('ödeyemeyen oyuncu iflas edince tüm para ve ipotekli arsalar alacaklıya geçer', () => {
    let s = started();
    give(s, 'b', 39);
    s.properties[39]!.houses = 5; // kira 2000
    give(s, 'a', 37);
    s.players[0]!.cash = 3;
    s.players[0]!.position = 36;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 2] });
    expect(s.phase).toBe('debt');
    const before = cashOf(s, 'b');
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'a' });
    expect(s.players.find((p) => p.id === 'a')!.bankrupt).toBe(true);
    expect(s.properties[37]!.ownerId).toBe('b');
    expect(s.properties[37]!.mortgaged).toBe(true);
    expect(cashOf(s, 'b')).toBe(before); // 3'ü kira gelince almıştı; eksi kısım kimseye gitmez
    expect(s.currentPlayerId).toBe('b');
  });

  it('varlıklar satılınca borç ödenebiliyorsa iflas: borç ödenir, artan para bankaya, arsalar sahipsiz', () => {
    let s = started();
    give(s, 'b', 39);
    give(s, 'a', 37);
    s.players[0]!.cash = 3;
    s.players[0]!.position = 36;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 2] }); // kira 50
    const before = cashOf(s, 'b');
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'a' });
    expect(cashOf(s, 'b')).toBe(before + 47); // 3'ü hemen almıştı, kalan 47 iflasta
    expect(s.properties[37]!.ownerId).toBeNull();
    expect(s.properties[37]!.mortgaged).toBe(false);
    expect(s.players.reduce((n, p) => n + p.cash, 0)).toBe(1500 + 1500 + 50 + 0 * 1); // a:0, b:1550, c:1500
  });

  it('bankaya borçluyken iflas edince mülkler bankaya döner', () => {
    let s = started();
    give(s, 'a', 37);
    s.players[0]!.cash = 0;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 3] });
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'a' });
    expect(s.properties[37]!.ownerId).toBeNull();
  });

  it('tek oyuncu kalınca oyun biter', () => {
    let s = started();
    s.players[2]!.bankrupt = true;
    s.players[1]!.cash = 0;
    s.currentPlayerId = 'b';
    s.players[1]!.position = 0;
    s = ok(s, { type: 'roll', playerId: 'b', dice: [1, 3] });
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'b' });
    expect(s.phase).toBe('finished');
    expect(s.winnerId).toBe('a');
    expect(fails(s, { type: 'end-turn', playerId: 'a' })).toMatch(/bitti/);
  });
});

describe('saf fonksiyon', () => {
  it('eski durumu değiştirmez', () => {
    const s = started();
    const snapshot = JSON.stringify(s);
    ok(s, { type: 'roll', playerId: 'a', dice: [1, 2] });
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it('geçersiz zar reddedilir', () => {
    const s = started();
    expect(fails(s, { type: 'roll', playerId: 'a', dice: [0, 7] })).toMatch(/zar/i);
  });
});


describe('Şans ve Kasa kartları', () => {
  /** Verilen kartı destenin başına koyar. */
  function rig(s: GameState, deck: 'chance' | 'chest', text: string): GameState {
    const idx = CARDS[deck].findIndex((c) => c.text.startsWith(text));
    if (idx < 0) throw new Error('kart yok: ' + text);
    s.decks[deck] = [idx, ...s.decks[deck].filter((i) => i !== idx)];
    return s;
  }
  const at = (s: GameState, id: string, pos: number) => {
    s.players.find((p) => p.id === id)!.position = pos;
    return s;
  };

  it('desteler 16 kart, her biri bir kez', () => {
    const s = started();
    // Grup kartları varsayılan açık: klasik 16 + grup kartları, her biri bir kez
    expect([...s.decks.chance].sort((a, b) => a - b)).toEqual(CARDS.chance.map((_, i) => i));
    expect([...s.decks.chest].sort((a, b) => a - b)).toEqual(CARDS.chest.map((_, i) => i));
    const classic = createGame('T', 'a', players, { groupCards: false });
    expect(classic.decks.chance.length).toBe(16);
    expect(classic.decks.chest.length).toBe(16);
  });

  it('para alma ve verme kartları', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Banka sana 50');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // 5 → 7 Şans
    expect(cashOf(s, 'a')).toBe(1550);
    expect(s.lastCard?.deck).toBe('chance');
    expect(s.decks.chance.length).toBe(CARDS.chance.length); // kart sona döndü
    expect(s.phase).toBe('roll'); // çift attı
  });

  it('İstanbul’a ilerle', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'İstanbul’a');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(posOf(s, 'a')).toBe(39);
    expect(s.phase).toBe('decision');
  });

  it('Başlangıç’a ilerle: 200 alır', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Başlangıç’a');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(posOf(s, 'a')).toBe(0);
    expect(cashOf(s, 'a')).toBe(1700);
  });

  it('Çorum’a ilerle, Başlangıç’tan geçerse maaş alır', () => {
    let s = rig(at(started(), 'a', 34), 'chance', 'Çorum’a');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // 34 → 36
    expect(posOf(s, 'a')).toBe(11);
    expect(cashOf(s, 'a')).toBe(1700);
  });

  it('3 kare geri: vergi karesine düşer', () => {
    let s = rig(at(started(), 'a', 5), 'chance', '3 kare geri');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // 7 → 4 vergi
    expect(posOf(s, 'a')).toBe(4);
    expect(cashOf(s, 'a')).toBe(1300);
  });

  it('hapse git kartı turu bitirir', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Doğrudan hapse');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    const a = s.players[0]!;
    expect(a.inJail).toBe(true);
    expect(a.position).toBe(10);
    expect(s.phase).toBe('end-turn');
  });

  it('en yakın istasyon: sahibine 2 kat kira', () => {
    let s = started();
    give(s, 'b', 15); // Sirkeci
    s = rig(at(s, 'a', 5), 'chance', 'En yakın istasyona');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // 7 → 15
    s = pay(s);
    expect(posOf(s, 'a')).toBe(15);
    expect(cashOf(s, 'a')).toBe(1500 - 50);
    expect(cashOf(s, 'b')).toBe(1550);
  });

  it('en yakın şirket: zarın 10 katı', () => {
    let s = started();
    give(s, 'b', 12);
    s = rig(at(s, 'a', 5), 'chance', 'En yakın şirkete');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    s = pay(s);
    expect(posOf(s, 'a')).toBe(12);
    expect(cashOf(s, 'a')).toBe(1500 - 20);
  });

  it('onarım kartı: ev ve otel sayısına göre', () => {
    let s = started();
    give(s, 'a', 1);
    give(s, 'a', 3);
    s.properties[1]!.houses = 2;
    s.properties[3]!.houses = 5;
    s = rig(at(s, 'a', 5), 'chance', 'Binalarını onar');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(cashOf(s, 'a')).toBe(1500 - (2 * 25 + 100));
  });

  it('Başkan kartı herkese öder; parası yetmezse borç', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Başkan seçildin');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(cashOf(s, 'a')).toBe(1400);
    expect(cashOf(s, 'b')).toBe(1550);
    expect(cashOf(s, 'c')).toBe(1550);

    let t = rig(at(started(), 'a', 5), 'chance', 'Başkan seçildin');
    t.players[0]!.cash = 60;
    t = ok(t, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(t.phase).toBe('debt');
    expect(t.debts[0]?.amount).toBe(40); // 60'ı hemen bölüştürdü, 40 eksik
    expect(cashOf(t, 'a')).toBe(-40);
    t = ok(t, { type: 'declare-bankruptcy', playerId: 'a' });
    expect(cashOf(t, 'b')).toBe(1530);
    expect(cashOf(t, 'c')).toBe(1530);
  });

  it('doğum günü: herkesten 10', () => {
    let s = rig(at(started(), 'a', 2), 'chest', 'Doğum günün');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // 2 → 4? vergi
    expect(posOf(s, 'a')).toBe(4);
    let t = rig(at(started(), 'a', 0), 'chest', 'Doğum günün');
    t = ok(t, { type: 'roll', playerId: 'a', dice: [1, 1] }); // 0 → 2 Kasa
    expect(cashOf(t, 'a')).toBe(1520);
    expect(cashOf(t, 'b')).toBe(1490);
  });

  it('Hapisten Çık kartı desteden çıkar, kullanılınca geri döner', () => {
    let s = rig(at(started(), 'a', 0), 'chest', 'Hapisten Çık');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(s.players[0]!.jailCards).toBe(1);
    expect(s.decks.chest.length).toBe(CARDS.chest.length - 1);
    expect(s.jailCardOut.chest).toBe(true);
    s.players[0]!.inJail = true;
    s.phase = 'jail';
    s = ok(s, { type: 'jail-card', playerId: 'a' });
    expect(s.decks.chest.length).toBe(CARDS.chest.length);
    expect(s.jailCardOut.chest).toBe(false);
  });
});

describe('takas ve kapitülasyon', () => {
  const at = (s: GameState, id: string, pos: number) => {
    s.players.find((p) => p.id === id)!.position = pos;
    return s;
  };
  const B = (o: Partial<{ cash: number; squares: number[]; jailCards: number; grants: any[] }> = {}) => ({
    cash: 0,
    squares: [] as number[],
    jailCards: 0,
    grants: [] as any[],
    ...o,
  });
  const propose = (s: GameState, from: string, to: string, give = B(), take = B(), settlesDebt = false): Action => ({
    type: 'trade-propose',
    playerId: from,
    toId: to,
    give,
    take,
    settlesDebt,
  });

  it('arsa ve para takası kabul edilince uygulanır', () => {
    let s = started();
    give(s, 'a', 1);
    give(s, 'b', 6);
    s = ok(s, propose(s, 'a', 'b', B({ squares: [1], cash: 100 }), B({ squares: [6] })));
    expect(s.trades!.length).toBe(1);
    expect(fails(s, { type: 'trade-accept', playerId: 'c' })).toMatch(/sana değil/);
    s = ok(s, { type: 'trade-accept', playerId: 'b' });
    expect(s.properties[1]!.ownerId).toBe('b');
    expect(s.properties[6]!.ownerId).toBe('a');
    expect(cashOf(s, 'a')).toBe(1400);
    expect(cashOf(s, 'b')).toBe(1600);
    expect(s.trades).toEqual([]);
  });

  it('red, geri çekme ve geçersiz teklifler', () => {
    let s = started();
    give(s, 'a', 1);
    expect(fails(s, propose(s, 'a', 'b', B({ squares: [3] })))).toMatch(/değil/);
    expect(fails(s, propose(s, 'a', 'b', B({ cash: 5000 })))).toMatch(/paraya/);
    expect(fails(s, propose(s, 'a', 'b'))).toMatch(/Boş/);
    s = ok(s, propose(s, 'a', 'b', B({ squares: [1] })));
    // Aynı anda başka teklifler de olabilir
    s = ok(s, propose(s, 'c', 'b', B({ cash: 1 })));
    expect(s.trades!.length).toBe(2);
    s = ok(s, { type: 'trade-reject', playerId: 'b', tradeId: s.trades![0]!.id });
    expect(s.trades!.length).toBe(1);
    expect(s.properties[1]!.ownerId).toBe('a');
    s = ok(s, propose(s, 'a', 'b', B({ squares: [1] })));
    s = ok(s, { type: 'trade-cancel', playerId: 'a', tradeId: s.trades!.find((t) => t.fromId === 'a')!.id });
    expect(s.trades!.map((t) => t.fromId)).toEqual(['c']);
  });

  it('evli grubun arsası takas edilemez', () => {
    let s = started();
    give(s, 'a', 1);
    give(s, 'a', 3);
    s.properties[1]!.houses = 1;
    expect(fails(s, propose(s, 'a', 'b', B({ squares: [3] })))).toMatch(/ev/);
  });

  it('ipotekli arsa ipotekli kalarak geçer', () => {
    let s = started();
    give(s, 'a', 1);
    s.properties[1]!.mortgaged = true;
    s = ok(s, propose(s, 'a', 'b', B({ squares: [1] })));
    s = ok(s, { type: 'trade-accept', playerId: 'b' });
    expect(s.properties[1]!.mortgaged).toBe(true);
    expect(s.properties[1]!.ownerId).toBe('b');
  });

  it('kapitülasyon: indirim uygulanır, geçiş hakkı biter', () => {
    let s = started();
    give(s, 'b', 6); // Kars, kira 6
    // b, a'ya Kars için %50, 1 geçiş verir
    s = ok(s, propose(s, 'b', 'a', B({ grants: [{ scope: { type: 'square', squareId: 6 }, discountPct: 50, uses: 1 }] })));
    s = ok(s, { type: 'trade-accept', playerId: 'a' });
    expect(s.capitulations.length).toBe(1);
    s = at(s, 'a', 4);
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    s = pay(s);
    expect(cashOf(s, 'a')).toBe(1500 - 3);
    expect(cashOf(s, 'b')).toBe(1503);
    expect(s.capitulations.length).toBe(0);
  });

  it('kapitülasyon: grup kapsamı sınırsız, en yüksek indirim seçilir', () => {
    let s = started();
    give(s, 'b', 6);
    give(s, 'b', 8);
    give(s, 'b', 9);
    s = ok(s, propose(s, 'b', 'a', B({ grants: [
      { scope: { type: 'group', group: 'lightblue' }, discountPct: 25, uses: null },
      { scope: { type: 'all' }, discountPct: 100, uses: 1 },
    ] })));
    s = ok(s, { type: 'trade-accept', playerId: 'a' });
    s = at(s, 'a', 4);
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // Kars: %100 → bedava, 1 hak biter
    expect(cashOf(s, 'a')).toBe(1500);
    expect(s.capitulations.length).toBe(1);
  });

  it('arsa el değiştirince o arsanın kapitülasyonu düşer', () => {
    let s = started();
    give(s, 'b', 6);
    s = ok(s, propose(s, 'b', 'a', B({ grants: [{ scope: { type: 'square', squareId: 6 }, discountPct: 50, uses: null }] })));
    s = ok(s, { type: 'trade-accept', playerId: 'a' });
    s = ok(s, propose(s, 'b', 'c', B({ squares: [6] })));
    s = ok(s, { type: 'trade-accept', playerId: 'c' });
    expect(s.capitulations.length).toBe(0);
  });


});

describe('kira anında ödenir, parası yetmezse eksiye düşer', () => {
  it('parası yetiyorsa kira hemen gider', () => {
    let s = started();
    give(s, 'b', 6);
    s.players[0]!.position = 4;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(cashOf(s, 'a')).toBe(1494);
    expect(cashOf(s, 'b')).toBe(1506);
    expect(s.phase).toBe('roll');
  });

  it('yetmezse eksiye düşer, satınca borç kapanır; satacak bir şey yoksa otomatik iflas edilebilir', () => {
    let s = started();
    give(s, 'b', 39);
    s.properties[39]!.houses = 1; // kira 200
    give(s, 'a', 1);
    s.players[0]!.cash = 50;
    s.players[0]!.position = 36;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 2] });
    expect(cashOf(s, 'a')).toBe(-150);
    expect(cashOf(s, 'b')).toBe(1550);
    expect(fails(s, { type: 'auto-bankrupt', playerId: 'a' })).toMatch(/satacak/);
    s = ok(s, { type: 'mortgage', playerId: 'a', squareId: 1 }); // +30 → -120
    expect(cashOf(s, 'a')).toBe(-120);
    s = ok(s, { type: 'auto-bankrupt', playerId: 'a' });
    expect(s.players[0]!.bankrupt).toBe(true);
    expect(s.properties[1]!.ownerId).toBe('b');
  });
});

describe('kendi arsanı açık artırmaya çıkarma', () => {
  it('en yüksek teklif veren alır, para satıcıya gider, tur kaldığı yerden sürer', () => {
    let s = started();
    give(s, 'a', 1);
    s = ok(s, { type: 'auction-start', playerId: 'a', squareId: 1 });
    expect(s.phase).toBe('auction');
    expect(s.auction!.startBid).toBe(30);
    expect(fails(s, { type: 'bid', playerId: 'a', amount: 40 })).toMatch(/Kendi arsana/);
    s = ok(s, { type: 'bid', playerId: 'b', amount: 40 });
    s = ok(s, { type: 'bid', playerId: 'c', amount: 55 });
    s = ok(s, { type: 'auction-end' });
    expect(s.properties[1]!.ownerId).toBe('c');
    expect(cashOf(s, 'a')).toBe(1555);
    expect(cashOf(s, 'c')).toBe(1445);
    expect(s.phase).toBe('roll'); // zar hâlâ atılmadı
    expect(s.currentPlayerId).toBe('a');
  });

  it('teklif yoksa arsa sahibinde kalır; sahip olmayan ya da evli grup başlatamaz', () => {
    let s = started();
    give(s, 'a', 1);
    give(s, 'a', 3);
    expect(fails(s, { type: 'auction-start', playerId: 'b', squareId: 1 })).toMatch(/Sıra/);
    expect(fails(s, { type: 'auction-start', playerId: 'a', squareId: 6 })).toMatch(/senin değil/);
    s.properties[3]!.houses = 1;
    expect(fails(s, { type: 'auction-start', playerId: 'a', squareId: 1 })).toMatch(/ev/);
    s.properties[3]!.houses = 0;
    s = ok(s, { type: 'auction-start', playerId: 'a', squareId: 1 });
    s = ok(s, { type: 'auction-end' });
    expect(s.properties[1]!.ownerId).toBe('a');
    expect(s.phase).toBe('roll');
  });
});

describe('açık artırma açılış fiyatı', () => {
  it('satıcı açılış fiyatını belirler', () => {
    let s = started();
    give(s, 'a', 1);
    expect(fails(s, { type: 'auction-start', playerId: 'a', squareId: 1, startBid: 0 })).toMatch(/en az 1/);
    s = ok(s, { type: 'auction-start', playerId: 'a', squareId: 1, startBid: 500 });
    expect(s.auction!.startBid).toBe(500);
    expect(fails(s, { type: 'bid', playerId: 'b', amount: 499 })).toMatch(/500/);
    s = ok(s, { type: 'bid', playerId: 'b', amount: 500 });
  });
});


describe('çoklu borç (doğum günü kartı)', () => {
  function birthday(cashA: number[]): GameState {
    let s = rigChest(started());
    s.players[1]!.cash = cashA[0]!;
    s.players[2]!.cash = cashA[1]!;
    s.players[0]!.position = 0;
    return ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // kare 2 Kasa
  }
  function rigChest(s: GameState): GameState {
    const idx = CARDS.chest.findIndex((c) => c.text.startsWith('Doğum günün'));
    s.decks.chest = [idx, ...s.decks.chest.filter((i) => i !== idx)];
    return s;
  }

  it('parası yetenler öder, yetmeyen borca girer ve oyun bekler', () => {
    let s = birthday([5, 500]);
    expect(s.phase).toBe('debt');
    expect(s.debts.length).toBe(1);
    expect(s.debts[0]).toMatchObject({ debtorId: 'b', creditorId: 'a', amount: 5 });
    expect(cashOf(s, 'b')).toBe(-5);
    expect(cashOf(s, 'a')).toBe(1515); // b'nin 5'i hemen geldi
    const bundle = { cash: 0, squares: [], jailCards: 0, grants: [] };
    // b, c'den takasla para bulur; para 0'ın üstüne çıkınca borç kendiliğinden kapanır
    s = ok(s, { type: 'trade-propose', playerId: 'b', toId: 'c', give: bundle, take: { ...bundle, cash: 20 }, settlesDebt: false });
    s = ok(s, { type: 'trade-accept', playerId: 'c' });
    expect(s.debts).toEqual([]);
    expect(cashOf(s, 'b')).toBe(15);
    expect(cashOf(s, 'a')).toBe(1520);
    expect(s.phase).toBe('roll'); // çift attığı için ek zar
  });

  it('iki borçlu: ikisi de kapanınca oyun sürer; borçlu iflas edince diğerleri beklemeye devam eder', () => {
    let s = birthday([5, 5]);
    expect(s.debts.length).toBe(2);
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'b' });
    expect(s.phase).toBe('debt');
    expect(s.debts.length).toBe(1);
    expect(s.currentPlayerId).toBe('a');
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'c' });
    expect(s.phase).toBe('finished'); // a tek kaldı
    expect(s.winnerId).toBe('a');
  });
});

describe('gönüllü iflas (borç yokken)', () => {
  it('her şey bankaya gider, sıra sonrakine geçer', () => {
    let s = started();
    give(s, 'a', 1);
    s.properties[1]!.mortgaged = true;
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'a' });
    expect(s.players[0]!.bankrupt).toBe(true);
    expect(s.properties[1]!.ownerId).toBeNull();
    expect(s.properties[1]!.mortgaged).toBe(false);
    expect(s.currentPlayerId).toBe('b');
    expect(s.phase).toBe('roll');
  });

  it('sırası olmayan oyuncu da iflas edebilir, sıra bozulmaz; açık artırmada edemez', () => {
    let s = started();
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'c' });
    expect(s.currentPlayerId).toBe('a');
    expect(s.phase).toBe('roll');
    let t = started();
    give(t, 'a', 1);
    t.phase = 'auction';
    t.auction = { squareId: 1, sellerId: 'a', startBid: 30, highBid: 0, highBidderId: null, resumePhase: 'roll' };
    expect(fails(t, { type: 'declare-bankruptcy', playerId: 'b' })).toMatch(/Açık artırma/);
  });

  it('iki oyunculu oyunda biri çekilince oyun biter', () => {
    let s = createGame('T', 'a', players.slice(0, 2));
    s = ok(s, { type: 'start-roll', playerId: 'a', dice: [6, 6] });
    s = ok(s, { type: 'start-roll', playerId: 'b', dice: [1, 2] });
    s = ok(s, { type: 'declare-bankruptcy', playerId: 'a' });
    expect(s.phase).toBe('finished');
    expect(s.winnerId).toBe('b');
  });
});


describe('grup kartları', () => {
  function rig(s: GameState, deck: 'chance' | 'chest', text: string): GameState {
    const idx = CARDS[deck].findIndex((c) => c.text.startsWith(text));
    if (idx < 0) throw new Error('kart yok: ' + text);
    s.decks[deck] = [idx, ...s.decks[deck].filter((i) => i !== idx)];
    return s;
  }
  const at = (s: GameState, id: string, pos: number) => {
    s.players.find((p) => p.id === id)!.position = pos;
    return s;
  };

  it('kripto: paranın %10’u gider', () => {
    let s = rig(at(started(), 'a', 0), 'chest', 'Kripto');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // 2 Kasa
    expect(cashOf(s, 'a')).toBe(1350);
  });

  it('taksi: 7 kare ileri', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Taksiye');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // 7 → 14
    expect(posOf(s, 'a')).toBe(14);
  });

  it('en zenginin yanına git', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Arkadaşın arabasıyla');
    s.players[2]!.cash = 5000;
    s.players[2]!.position = 25;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(posOf(s, 'a')).toBe(25);
  });

  it('bir tur bekle: sırası gelince atlanır', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Sınav haftası');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] }); // çift olsa da tur biter
    expect(s.phase).toBe('end-turn');
    s = ok(s, { type: 'end-turn', playerId: 'a' });
    s = ok(s, { type: 'roll', playerId: 'b', dice: [1, 2] });
    s = pay(s);
    if (s.phase === 'decision') s = ok(s, { type: 'buy', playerId: 'b' });
    s = ok(s, { type: 'end-turn', playerId: 'b' });
    expect(s.currentPlayerId).toBe('c');
    s.players[2]!.position = 0;
    s = ok(s, { type: 'roll', playerId: 'c', dice: [1, 3] });
    s = ok(s, { type: 'end-turn', playerId: 'c' });
    expect(s.currentPlayerId).toBe('b'); // a atlandı
  });

  it('yer değiştirme seçimi', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Kopya');
    s.players[1]!.position = 30 - 30 + 21;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(s.phase).toBe('choose');
    expect(fails(s, { type: 'choose', playerId: 'b', targetId: 'c' })).toMatch(/senin değil/);
    s = ok(s, { type: 'choose', playerId: 'a', targetId: 'b' });
    expect(posOf(s, 'a')).toBe(21);
    expect(posOf(s, 'b')).toBe(7);
    expect(s.phase).toBe('roll'); // çift atmıştı
  });

  it('en zenginden al, en fakire öde', () => {
    let s = rig(at(started(), 'a', 5), 'chance', 'Ortak hesaptan');
    s.players[1]!.cash = 3000;
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(cashOf(s, 'a')).toBe(1600);
    expect(cashOf(s, 'b')).toBe(2900);
    let t = rig(at(started(), 'a', 5), 'chance', 'Gruba yeni üye');
    t.players[2]!.cash = 10;
    t = ok(t, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(cashOf(t, 'c')).toBe(110);
  });

  it('bedava ev ve arsa başına para', () => {
    let s = started();
    give(s, 'a', 1);
    give(s, 'a', 3);
    s = rig(at(s, 'a', 0), 'chest', 'Belediye');
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(s.phase).toBe('choose');
    s = ok(s, { type: 'choose', playerId: 'a', squareId: 3 });
    expect(s.properties[3]!.houses).toBe(1);
    expect(cashOf(s, 'a')).toBe(1500);
    let t = started();
    give(t, 'a', 1);
    give(t, 'a', 6);
    t = rig(at(t, 'a', 0), 'chest', 'Deprem');
    t = ok(t, { type: 'roll', playerId: 'a', dice: [1, 1] });
    expect(cashOf(t, 'a')).toBe(1530);
  });
});


describe('çoklu takas teklifleri', () => {
  const B = (o: Partial<{ cash: number; squares: number[] }> = {}) => ({ cash: 0, squares: [] as number[], jailCards: 0, grants: [], ...o });
  it('bir oyuncuya birden çok teklif gelir, turlar boyunca durur; revize karşı teklif olur', () => {
    let s = started();
    give(s, 'a', 1);
    s = ok(s, { type: 'trade-propose', playerId: 'b', toId: 'a', give: B({ cash: 50 }), take: B({ squares: [1] }), settlesDebt: false });
    s = ok(s, { type: 'trade-propose', playerId: 'c', toId: 'a', give: B({ cash: 70 }), take: B({ squares: [1] }), settlesDebt: false });
    expect(s.trades!.filter((t) => t.toId === 'a').length).toBe(2);
    // tur geçer, teklifler durur
    s = ok(s, { type: 'roll', playerId: 'a', dice: [2, 2] });
    s = ok(s, { type: 'roll', playerId: 'a', dice: [1, 3] });
    s = pay(s);
    if (s.phase === 'decision') s = ok(s, { type: 'decline', playerId: 'a' });
    if (s.phase === 'auction') s = ok(s, { type: 'auction-end' });
    if (s.phase === 'end-turn') s = ok(s, { type: 'end-turn', playerId: 'a' });
    expect(s.trades!.length).toBe(2);
    // a, b'nin teklifini revize eder: 100 ister
    const fromB = s.trades!.find((t) => t.fromId === 'b')!;
    s = ok(s, { type: 'trade-propose', playerId: 'a', toId: 'b', give: B({ squares: [1] }), take: B({ cash: 100 }), settlesDebt: false, replaces: fromB.id });
    expect(s.trades!.some((t) => t.id === fromB.id)).toBe(false);
    expect(s.tradeHistory!.find((r) => r.id === fromB.id)!.status).toBe('countered');
    const counter = s.trades!.find((t) => t.fromId === 'a')!;
    s = ok(s, { type: 'trade-accept', playerId: 'b', tradeId: counter.id });
    expect(s.properties[1]!.ownerId).toBe('b');
    // c'nin teklifi artık geçersiz (a'nın arsası yok)
    const fromC = s.trades!.find((t) => t.fromId === 'c')!;
    expect(fails(s, { type: 'trade-accept', playerId: 'a', tradeId: fromC.id })).toMatch(/geçersiz/);
  });
});

describe('otomatik oynama (süre dolunca)', () => {
  it('zar atar, boş arsayı almaz, tur geçer', () => {
    let s = createGame('T', 'a', players, { autoAuction: false });
    s = ok(s, { type: 'start-roll', playerId: 'a', dice: [6, 6] });
    s = ok(s, { type: 'start-roll', playerId: 'b', dice: [4, 4] });
    s = ok(s, { type: 'start-roll', playerId: 'c', dice: [1, 2] });
    s = ok(s, { type: 'auto-play', dice: [1, 2] }); // 3 Ardahan
    expect(posOf(s, 'a')).toBe(3);
    expect(s.properties[3]!.ownerId).toBeNull();
    expect(s.currentPlayerId).toBe('b');
  });

  it('kira için eksiye düşerse önce ipotek eder, sonra ev satar; yetmezse iflas eder', () => {
    let s = started();
    give(s, 'b', 39);
    s.properties[39]!.houses = 2; // kira 600
    give(s, 'a', 1);
    give(s, 'a', 3);
    s.properties[1]!.houses = 1;
    s.properties[3]!.houses = 1;
    give(s, 'a', 5); // istasyon, ipotek 100
    s.players[0]!.cash = 400;
    s.players[0]!.position = 36;
    s = ok(s, { type: 'auto-play', dice: [1, 2] });
    // 400 - 600 = -200 → istasyon ipotek (+100) → 2 ev sat (+50) → arsalar ipotek (+60) = +10
    expect(cashOf(s, 'a')).toBe(10);
    expect(s.properties[5]!.mortgaged).toBe(true);
    expect(s.currentPlayerId).toBe('b');

    let t = started();
    give(t, 'b', 39);
    t.properties[39]!.houses = 5;
    t.players[0]!.cash = 100;
    t.players[0]!.position = 36;
    t = ok(t, { type: 'auto-play', dice: [1, 2] });
    expect(t.players[0]!.bankrupt).toBe(true);
  });
});
