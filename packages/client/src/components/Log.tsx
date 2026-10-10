import type { GameState } from '@monopoly/shared';
import { useEffect, useRef } from 'react';

export function Log({ game }: { game: GameState }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [game.log.length, game.version]);
  return (
    <section className="card">
      <h2>Oyun günlüğü</h2>
      <div className="messages log" ref={box}>
        {game.log.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
    </section>
  );
}
