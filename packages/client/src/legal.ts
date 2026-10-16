import { applyAction, type Action, type GameState, type TradeBundle } from '@monopoly/shared';

/** İstemcinin sunucuya gönderebileceği komutlar (zar ve oyuncu kimliğini sunucu ekler). */
export type ClientAction =
  | {
      type:
        | 'start-roll'
        | 'roll'
        | 'jail-roll'
        | 'buy'
        | 'decline'
        | 'jail-pay'
        | 'jail-card'
        | 'pay-debt'
        | 'declare-bankruptcy'
        | 'end-turn';
    }
  | { type: 'trade-accept' | 'trade-reject' | 'trade-cancel'; tradeId: number }
  | { type: 'trade-propose'; toId: string; give: TradeBundle; take: TradeBundle; replaces?: number }
  | { type: 'bid'; amount: number }
  | { type: 'build-house' | 'sell-house' | 'mortgage' | 'unmortgage'; squareId: number }
  | { type: 'auction-start'; squareId: number; startBid?: number }
  | { type: 'choose'; targetId?: string; squareId?: number };

function toEngine(a: ClientAction, playerId: string): Action {
  switch (a.type) {
    case 'start-roll':
    case 'roll':
    case 'jail-roll':
      return { type: a.type, playerId, dice: [1, 2] }; // sadece geçerlilik denemesi, gerçek zarı sunucu atar
    case 'bid':
      return { type: 'bid', playerId, amount: a.amount };
    case 'build-house':
    case 'sell-house':
    case 'mortgage':
    case 'unmortgage':
      return { type: a.type, playerId, squareId: a.squareId };
    case 'auction-start':
      return { type: 'auction-start', playerId, squareId: a.squareId, startBid: a.startBid };
    case 'choose':
      return { type: 'choose', playerId, targetId: a.targetId, squareId: a.squareId };
    case 'trade-propose':
      return { type: 'trade-propose', playerId, toId: a.toId, give: a.give, take: a.take, settlesDebt: false, replaces: a.replaces };
    case 'trade-accept':
    case 'trade-reject':
    case 'trade-cancel':
      return { type: a.type, playerId, tradeId: a.tradeId };
    default:
      return { type: a.type, playerId };
  }
}

/**
 * Kural motoru ortak pakette olduğu için istemci, komutun geçerli olup olmadığını
 * göndermeden önce aynı kodla deneyebilir (butonları aktif/pasif yapmak için).
 * Son karar yine sunucudadır.
 */
export function check(game: GameState, me: string, action: ClientAction): { ok: boolean; reason: string } {
  const r = applyAction(game, toEngine(action, me));
  return r.ok ? { ok: true, reason: '' } : { ok: false, reason: r.error };
}
