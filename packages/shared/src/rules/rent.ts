import { BOARD, GROUP_SQUARES, STATION_SQUARES, UTILITY_SQUARES, type ColorGroup } from '../board';
import type { GameState } from '../types';

/** Bir renk grubunun tamamı aynı oyuncuda mı? (ipotek durumu fark etmez) */
export function ownsFullGroup(state: GameState, ownerId: string, group: ColorGroup): boolean {
  return GROUP_SQUARES[group].every((id) => state.properties[id]?.ownerId === ownerId);
}

function countOwned(state: GameState, ownerId: string, squares: number[]): number {
  return squares.filter((id) => state.properties[id]?.ownerId === ownerId).length;
}

/**
 * Bir karede ödenecek kira. Sahipsiz ya da ipotekli ise 0.
 * Kapitülasyon indirimi bu fonksiyonun üstünde uygulanır (sonraki aşama).
 */
export function computeRent(state: GameState, squareId: number): number {
  const sq = BOARD[squareId];
  const prop = state.properties[squareId];
  if (!sq || !prop || !prop.ownerId || prop.mortgaged) return 0;
  const owner = prop.ownerId;

  switch (sq.kind) {
    case 'property': {
      if (prop.houses > 0) return sq.rents[prop.houses];
      const monopoly = ownsFullGroup(state, owner, sq.group);
      return sq.rents[0] * (monopoly ? 2 : 1);
    }
    case 'station': {
      const n = countOwned(state, owner, STATION_SQUARES);
      return 25 * 2 ** (n - 1);
    }
    case 'utility': {
      const n = countOwned(state, owner, UTILITY_SQUARES);
      const sum = state.dice ? state.dice[0] + state.dice[1] : 0;
      return (n >= 2 ? 10 : 4) * sum;
    }
    default:
      return 0;
  }
}
