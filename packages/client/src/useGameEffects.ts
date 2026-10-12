import type { GameState } from '@monopoly/shared';
import { useEffect, useRef } from 'react';
import { sfx } from './sound';

/** Oyun durumundaki değişikliklere ses ve titreşim ekler. */
export function useGameEffects(game: GameState | null, me: string | null) {
  const prev = useRef<{ roll: number; turnMine: boolean; cash: number | null; card: string; phase: string } | null>(null);
  useEffect(() => {
    if (!game) {
      prev.current = null;
      return;
    }
    const mine = game.players.find((p) => p.id === me);
    const turnMine = game.currentPlayerId === me && (game.phase === 'roll' || game.phase === 'jail');
    const now = {
      roll: game.rollSeq ?? 0,
      turnMine,
      cash: mine ? mine.cash : null,
      card: game.lastCard ? `${game.rollSeq ?? 0}:${game.lastCard.deck}:${game.lastCard.text}` : '',
      phase: game.phase,
    };
    const was = prev.current;
    prev.current = now;
    if (!was) return; // ilk yüklemede ses yok

    if (now.roll !== was.roll) sfx.dice();
    if (now.card && now.card !== was.card) {
      window.setTimeout(() => sfx.card(), 350);
    }
    if (now.turnMine && !was.turnMine) {
      window.setTimeout(() => sfx.turn(), 500);
      try {
        navigator.vibrate?.(120);
      } catch {
        /* desteklenmiyor */
      }
    }
    if (now.cash !== null && was.cash !== null && now.cash !== was.cash) {
      window.setTimeout(() => (now.cash! > was.cash! ? sfx.coinUp() : sfx.coinDown()), 250);
    }
    if (now.phase === 'finished' && was.phase !== 'finished') sfx.win();
  }, [game, me]);
}
