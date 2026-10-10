import { randomInt } from 'node:crypto';
import type { Action } from '@monopoly/shared';
import { z } from 'zod';

const scopeSchema = z.union([
  z.object({ type: z.literal('square'), squareId: z.number().int().min(0).max(39) }),
  z.object({
    type: z.literal('group'),
    group: z.enum(['brown', 'lightblue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkblue']),
  }),
  z.object({ type: z.literal('all') }),
]);

const bundleSchema = z.object({
  cash: z.number().int().min(0).max(1_000_000),
  squares: z.array(z.number().int().min(0).max(39)).max(28),
  jailCards: z.number().int().min(0).max(2),
  grants: z
    .array(
      z.object({
        scope: scopeSchema,
        discountPct: z.number().int().min(1).max(100),
        uses: z.number().int().min(1).max(99).nullable(),
      }),
    )
    .max(8),
});

/** İstemciden gelebilen komutlar. Zar ve oyuncu kimliğini sunucu ekler; `auction-end` sadece sunucuya aittir. */
export const clientActionSchema = z.union([
  z.object({
    type: z.enum([
      'start-roll',
      'roll',
      'jail-roll',
      'buy',
      'decline',
      'jail-pay',
      'jail-card',
      'pay-debt',
      'declare-bankruptcy',
      'end-turn',
      'trade-accept',
      'trade-reject',
      'trade-cancel',
    ]),
  }),
  z.object({
    type: z.literal('trade-propose'),
    toId: z.string().min(1).max(64),
    give: bundleSchema,
    take: bundleSchema,
    settlesDebt: z.boolean(),
  }),
  z.object({
    type: z.literal('auction-start'),
    squareId: z.number().int().min(0).max(39),
    startBid: z.number().int().min(1).max(1_000_000).optional(),
  }),
  z.object({ type: z.literal('bid'), amount: z.number().int().min(0).max(1_000_000) }),
  z.object({
    type: z.enum(['build-house', 'sell-house', 'mortgage', 'unmortgage']),
    squareId: z.number().int().min(0).max(39),
  }),
]);

export type ClientAction = z.infer<typeof clientActionSchema>;

const rollDie = () => randomInt(1, 7);

/** İstemci komutunu motor komutuna çevirir: oyuncu kimliği oturumdan, zar sunucudan gelir. */
export function toEngineAction(a: ClientAction, playerId: string): Action {
  switch (a.type) {
    case 'start-roll':
    case 'roll':
    case 'jail-roll':
      return { type: a.type, playerId, dice: [rollDie(), rollDie()] };
    case 'bid':
      return { type: 'bid', playerId, amount: a.amount };
    case 'build-house':
    case 'sell-house':
    case 'mortgage':
    case 'unmortgage':
      return { type: a.type, playerId, squareId: a.squareId };
    case 'auction-start':
      return { type: 'auction-start', playerId, squareId: a.squareId, startBid: a.startBid };
    case 'trade-propose':
      return { type: 'trade-propose', playerId, toId: a.toId, give: a.give, take: a.take, settlesDebt: a.settlesDebt };
    default:
      return { type: a.type, playerId };
  }
}
