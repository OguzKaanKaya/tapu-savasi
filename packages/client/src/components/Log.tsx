import type { GameState } from '@monopoly/shared';
import { useEffect, useRef } from 'react';

/** Oyun günlüğünün tamamı (en yeni altta). */
export function Log({ game }: { game: GameState }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [game.log.length, game.version]);
  return (
    <div className="messages log" ref={box}>
      {game.log.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </div>
  );
}
