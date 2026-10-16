import type { GameState } from '@monopoly/shared';
import { useEffect, useRef } from 'react';
import { busyLeft } from './motion';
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
    // Kart sesi, kartın ekranda açıldığı anda tahtadan çalınır (Board.tsx).
    // Tahta aynı güncellemede piyon süresini (markBusy) bildirir; onu okumak için bir an bekle,
    // sonra piyon/zar bitince çal: para rozeti (AnimatedCash) ve sıra başlığıyla aynı anda.
    const afterMotion = (fn: () => void) => window.setTimeout(() => window.setTimeout(fn, busyLeft()), 0);
    if (now.turnMine && !was.turnMine) {
      afterMotion(() => {
        sfx.turn();
        try {
          navigator.vibrate?.(120);
        } catch {
          /* desteklenmiyor */
        }
      });
    }
    if (now.cash !== null && was.cash !== null && now.cash !== was.cash) {
      const up = now.cash > was.cash;
      afterMotion(() => (up ? sfx.coinUp() : sfx.coinDown()));
    }
    if (now.phase === 'finished' && was.phase !== 'finished') sfx.win();
  }, [game, me]);
}
