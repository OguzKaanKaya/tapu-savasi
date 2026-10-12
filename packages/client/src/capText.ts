import { BOARD, type CapScope, type Capitulation, type GameState } from '@monopoly/shared';
import { GROUP_NAMES } from './theme';

/** "sahibi X olan ___" cümlesine giren kapsam: tüm arsalarda / Kırmızı grup arsalarında / Konya arsasında */
export function scopePlace(s: CapScope): string {
  if (s.type === 'all') return 'tüm arsalarda';
  if (s.type === 'group') return `${GROUP_NAMES[s.group]} grup arsalarında`;
  return `${BOARD[s.squareId]!.name} arsasında`;
}

export function discountText(pct: number): string {
  return pct >= 100 ? 'hiç kira ödemez' : `%${pct} indirimli kira öder`;
}

export function usesText(uses: number | null, left = false): string {
  if (uses === null) return 'sınırsız';
  return left ? `${uses} geçiş kaldı` : `${uses} geçişlik`;
}

/** Takas teklifinde: "Sahibi Oğuz olan tüm arsalarda Can %50 indirimli kira öder (1 geçişlik)" */
export function grantSentence(scope: CapScope, giver: string, receiver: string, pct: number, uses: number | null): string {
  return `Sahibi ${giver} olan ${scopePlace(scope)} ${receiver} ${discountText(pct)} (${usesText(uses)})`;
}

/** Kapsam bu kareyi kapsıyor mu? */
export function covers(scope: CapScope, squareId: number): boolean {
  const sq = BOARD[squareId]!;
  if (scope.type === 'all') return true;
  if (scope.type === 'square') return scope.squareId === squareId;
  return sq.kind === 'property' && sq.group === scope.group;
}

/** Oyuncunun bu karede kullanabileceği en iyi kapitülasyon (arsa sahibi verdiyse). */
export function capFor(game: GameState, holderId: string, squareId: number): Capitulation | null {
  const ownerId = game.properties[squareId]?.ownerId;
  if (!ownerId || ownerId === holderId) return null;
  let best: Capitulation | null = null;
  for (const c of game.capitulations ?? []) {
    if (c.holderId !== holderId || c.grantorId !== ownerId || !covers(c.scope, squareId)) continue;
    if (!best || c.discountPct > best.discountPct) best = c;
  }
  return best;
}
