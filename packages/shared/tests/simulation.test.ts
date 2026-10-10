import { describe, expect, it } from 'vitest';
import { simulateGame } from '../scripts/simulate';

describe('rastgele simülasyon', () => {
  it('renk grupları dağıtılmış oyunlar değişmezleri bozmadan bir kazananla biter', () => {
    let finished = 0;
    const total = 40;
    for (let seed = 1; seed <= total; seed++) {
      const r = simulateGame(seed, 2 + (seed % 5), { autoAuction: seed % 2 === 0 }, 8000, true);
      if (r.finished) finished++;
    }
    expect(finished).toBeGreaterThan(total * 0.8);
  }, 120000);

  it('takassız oyunlar uzun sürse de değişmezler bozulmaz', () => {
    for (let seed = 100; seed < 120; seed++) {
      simulateGame(seed, 2 + (seed % 5), { autoAuction: seed % 2 === 0 }, 1500, false);
    }
  }, 120000);
});
