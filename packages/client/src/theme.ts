import { BOARD, type ColorGroup } from '@monopoly/shared';

export const GROUP_COLORS: Record<ColorGroup, string> = {
  brown: '#955436',
  lightblue: '#8fd3f4',
  pink: '#d93a96',
  orange: '#f7941d',
  red: '#e0262d',
  yellow: '#f2d600',
  green: '#1fa65a',
  darkblue: '#1b5fb4',
};

export const money = (n: number) => n.toLocaleString('tr-TR');

export const GROUP_NAMES: Record<ColorGroup, string> = {
  brown: 'Kahverengi',
  lightblue: 'Açık mavi',
  pink: 'Pembe',
  orange: 'Turuncu',
  red: 'Kırmızı',
  yellow: 'Sarı',
  green: 'Yeşil',
  darkblue: 'Lacivert',
};

/** Karenin rengi: arsada grup rengi, istasyonda gri, şirkette turkuaz. */
export function squareColor(id: number): string {
  const sq = BOARD[id]!;
  if (sq.kind === 'property') return GROUP_COLORS[sq.group];
  if (sq.kind === 'station') return '#8e9ab3';
  if (sq.kind === 'utility') return '#4fb8d4';
  return '#5b4fa0';
}

const TR_ASCII: Record<string, string> = { ı: 'i', i: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

/** Şehir adı -> resim dosya adı (uzantısız): "Kahramanmaraş" -> "kahramanmaras" (küçük harf, Türkçe karaktersiz, boşluk/noktalama yok). */
export function cityImageName(name: string): string {
  return name
    .toLocaleLowerCase('tr')
    .replace(/[ışğüöçâîû]/g, (c) => TR_ASCII[c] ?? c)
    .replace(/[^a-z0-9]/g, '');
}

/** Şehir resmi için sırayla denenen uzantılar. */
export const CITY_IMAGE_EXTS = ['jpg', 'webp'] as const;

/** "Kırmızı grup" / "İstasyon" / "Şirket" */
export function groupLabel(id: number): string {
  const sq = BOARD[id]!;
  if (sq.kind === 'property') return `${GROUP_NAMES[sq.group]} grup`;
  if (sq.kind === 'station') return 'İstasyon';
  if (sq.kind === 'utility') return 'Şirket';
  return '';
}
