// 40 karelik tahta, arsa adları Türkiye illeri. Fiyat ve kira yapısı klasik Monopoly ile aynıdır.

export type ColorGroup =
  | 'brown'
  | 'lightblue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'darkblue';

export type Square =
  | { id: number; kind: 'go'; name: string }
  | { id: number; kind: 'jail'; name: string }
  | { id: number; kind: 'parking'; name: string }
  | { id: number; kind: 'gotojail'; name: string }
  | { id: number; kind: 'chance'; name: string }
  | { id: number; kind: 'chest'; name: string }
  | { id: number; kind: 'tax'; name: string; amount: number }
  | {
      id: number;
      kind: 'property';
      name: string;
      group: ColorGroup;
      price: number;
      /** [evsiz, 1 ev, 2 ev, 3 ev, 4 ev, otel] */
      rents: [number, number, number, number, number, number];
      houseCost: number;
    }
  | { id: number; kind: 'station'; name: string; price: number }
  | { id: number; kind: 'utility'; name: string; price: number };

export type OwnableSquare = Extract<Square, { kind: 'property' | 'station' | 'utility' }>;

const prop = (
  id: number,
  name: string,
  group: ColorGroup,
  price: number,
  rents: [number, number, number, number, number, number],
  houseCost: number,
): Square => ({ id, kind: 'property', name, group, price, rents, houseCost });

const station = (id: number, name: string): Square => ({ id, kind: 'station', name, price: 200 });
const utility = (id: number, name: string): Square => ({ id, kind: 'utility', name, price: 150 });

export const BOARD: Square[] = [
  { id: 0, kind: 'go', name: 'Başlangıç' },
  prop(1, 'Hakkâri', 'brown', 60, [2, 10, 30, 90, 160, 250], 50),
  { id: 2, kind: 'chest', name: 'Kasa' },
  prop(3, 'Ardahan', 'brown', 60, [4, 20, 60, 180, 320, 450], 50),
  { id: 4, kind: 'tax', name: 'Gelir Vergisi', amount: 200 },
  station(5, 'Haydarpaşa Garı'),
  prop(6, 'Kars', 'lightblue', 100, [6, 30, 90, 270, 400, 550], 50),
  { id: 7, kind: 'chance', name: 'Şans' },
  prop(8, 'Erzurum', 'lightblue', 100, [6, 30, 90, 270, 400, 550], 50),
  prop(9, 'Sivas', 'lightblue', 120, [8, 40, 100, 300, 450, 600], 50),
  { id: 10, kind: 'jail', name: 'Hapis / Ziyaret' },
  prop(11, 'Çorum', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  utility(12, 'Elektrik İdaresi'),
  prop(13, 'Tokat', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  prop(14, 'Samsun', 'pink', 160, [12, 60, 180, 500, 700, 900], 100),
  station(15, 'Sirkeci Garı'),
  prop(16, 'Trabzon', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  { id: 17, kind: 'chest', name: 'Kasa' },
  prop(18, 'Denizli', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  prop(19, 'Eskişehir', 'orange', 200, [16, 80, 220, 600, 800, 1000], 100),
  { id: 20, kind: 'parking', name: 'Ücretsiz Otopark' },
  prop(21, 'Konya', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  { id: 22, kind: 'chance', name: 'Şans' },
  prop(23, 'Kayseri', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  prop(24, 'Bursa', 'red', 240, [20, 100, 300, 750, 925, 1100], 150),
  station(25, 'Basmane Garı'),
  prop(26, 'Gaziantep', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  prop(27, 'Adana', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  utility(28, 'Su İdaresi'),
  prop(29, 'Mersin', 'yellow', 280, [24, 120, 360, 850, 1025, 1200], 150),
  { id: 30, kind: 'gotojail', name: 'Hapse Git' },
  prop(31, 'Antalya', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  prop(32, 'İzmir', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  { id: 33, kind: 'chest', name: 'Kasa' },
  prop(34, 'Muğla', 'green', 320, [28, 150, 450, 1000, 1200, 1400], 200),
  station(35, 'Alsancak Garı'),
  { id: 36, kind: 'chance', name: 'Şans' },
  prop(37, 'Ankara', 'darkblue', 350, [35, 175, 500, 1100, 1300, 1500], 200),
  { id: 38, kind: 'tax', name: 'Lüks Vergisi', amount: 100 },
  prop(39, 'İstanbul', 'darkblue', 400, [50, 200, 600, 1400, 1700, 2000], 200),
];

export const BOARD_SIZE = BOARD.length;
export const JAIL_POSITION = 10;

export function isOwnable(sq: Square): sq is OwnableSquare {
  return sq.kind === 'property' || sq.kind === 'station' || sq.kind === 'utility';
}

/** Renk grubundaki kare numaraları. */
export const GROUP_SQUARES: Record<ColorGroup, number[]> = (() => {
  const groups = {} as Record<ColorGroup, number[]>;
  for (const sq of BOARD) {
    if (sq.kind === 'property') (groups[sq.group] ??= []).push(sq.id);
  }
  return groups;
})();

export const STATION_SQUARES = BOARD.filter((s) => s.kind === 'station').map((s) => s.id);
export const UTILITY_SQUARES = BOARD.filter((s) => s.kind === 'utility').map((s) => s.id);

export function mortgageValue(sq: OwnableSquare): number {
  return Math.floor(sq.price / 2);
}

/** İpoteği kaldırmanın bedeli: ipotek değeri + faiz (yukarı yuvarlanır). */
export function unmortgageCost(sq: OwnableSquare, interest: number): number {
  // Kayan nokta hatasına karşı yuvarla (50 * 1.1 = 55.00000000000001)
  return Math.ceil(Math.round(mortgageValue(sq) * (1 + interest) * 1e6) / 1e6);
}
