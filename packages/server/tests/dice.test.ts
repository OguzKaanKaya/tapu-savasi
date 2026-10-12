import { describe, expect, it } from 'vitest';
import { rollFor } from '../src/actions';

const rate = (dc: number, n = 30000) => {
  let doubles = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = rollFor(dc);
    expect(a).toBeGreaterThanOrEqual(1);
    expect(b).toBeLessThanOrEqual(6);
    if (a === b) doubles++;
  }
  return doubles / n;
};

describe('zar olasılıkları', () => {
  it('ilk atış adil (~%16.7), bir çiftten sonra ~%20, iki çiftten sonra ~%30', () => {
    expect(rate(0)).toBeCloseTo(1 / 6, 1);
    expect(Math.abs(rate(1) - 0.2)).toBeLessThan(0.015);
    expect(Math.abs(rate(2) - 0.3)).toBeLessThan(0.015);
  });
});
