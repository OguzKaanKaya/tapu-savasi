/** Oyuncunun seçebileceği piyonlar (lobide, herkes farklı). */
export const PAWNS = ['hat', 'plane', 'car', 'ship', 'rocket', 'crown', 'cat', 'umbrella', 'trophy', 'diamond'] as const;
export type PawnId = (typeof PAWNS)[number];

export const PAWN_NAMES: Record<PawnId, string> = {
  hat: 'Şapka',
  plane: 'Uçak',
  car: 'Araba',
  ship: 'Gemi',
  rocket: 'Roket',
  crown: 'Taç',
  cat: 'Kedi',
  umbrella: 'Şemsiye',
  trophy: 'Kupa',
  diamond: 'Elmas',
};
