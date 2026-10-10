import type { ColorGroup } from '@monopoly/shared';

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
