import { useEffect, useRef, useState } from 'react';
import { money } from '../theme';

const HOLD_MS = 650;
const TWEEN_MS = 900;

/**
 * Para değişimi animasyonu: önce yanında +10 (yeşil) / -10 (kırmızı) görünür,
 * sonra fark azalırken para yavaşça yeni değere akar (+10 → +6 → +2, 1100 → 1106 → 1110).
 */
export function AnimatedCash({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [delta, setDelta] = useState(0);
  const shownRef = useRef(value);
  const target = useRef(value);
  const raf = useRef(0);
  const hold = useRef(0);

  useEffect(() => {
    if (value === target.current) return;
    target.current = value;
    window.cancelAnimationFrame(raf.current);
    window.clearTimeout(hold.current);
    const start = shownRef.current;
    const d = value - start;
    setDelta(d);
    hold.current = window.setTimeout(() => {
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
    }, HOLD_MS);
  }, [value]);

  useEffect(
    () => () => {
      window.cancelAnimationFrame(raf.current);
      window.clearTimeout(hold.current);
    },
    [],
  );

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
