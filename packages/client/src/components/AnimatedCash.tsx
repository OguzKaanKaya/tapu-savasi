import { useEffect, useRef, useState } from 'react';
import { busyLeft } from '../motion';
import { money } from '../theme';

/** Toplam ~1.8 sn: önce fark rozeti görünür, sonra para akar (miktardan bağımsız). */
const HOLD_MS = 700;
const TWEEN_MS = 1100;

/**
 * Para değişimi animasyonu (her türlü para değişiminde çalışır: kira, kart, maaş, satış, takas...).
 * Piyon yürüyorsa önce yerine varması beklenir. Sonra yanında +10 (yeşil) / −10 (kırmızı)
 * görünür ve fark azalırken para yavaşça yeni değere akar (+10 → +6 → +2, 1100 → 1106 → 1110).
 */
export function AnimatedCash({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [delta, setDelta] = useState(0);
  const shownRef = useRef(value);
  const target = useRef(value);
  const raf = useRef(0);
  const timers = useRef<number[]>([]);

  const clearAll = () => {
    window.cancelAnimationFrame(raf.current);
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  };
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  useEffect(() => {
    if (value === target.current) return;
    target.current = value;
    clearAll();
    const start = shownRef.current;
    const d = value - start;

    const tween = () => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / TWEEN_MS);
        const e = 1 - (1 - k) ** 3;
        const cur = Math.round(start + d * e);
        shownRef.current = cur;
        setShown(cur);
        setDelta(k < 1 ? Math.round(d * (1 - e)) : 0);
        if (k < 1) raf.current = window.requestAnimationFrame(tick);
      };
      raf.current = window.requestAnimationFrame(tick);
    };

    // Tahta aynı güncellemede piyon süresini bildirir; onu okumak için bir an bekle
    later(() => {
      later(() => {
        setDelta(d);
        later(tween, HOLD_MS);
      }, busyLeft());
    }, 0);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => clearAll, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span className="cash-anim">
      {delta !== 0 && (
        <span className={`cash-delta ${delta > 0 ? 'up' : 'down'}`}>
          {delta > 0 ? '+' : '−'}
          {money(Math.abs(delta))}
        </span>
      )}
      <span className={`cash${shown < 0 ? ' neg' : ''}`}>{money(shown)}</span>
    </span>
  );
}
