import type { GameState } from '@monopoly/shared';
import { useState } from 'react';
import type { ChatMessage } from '../useConnection';
import { Chat } from './Chat';
import { Log } from './Log';

/** Sohbet ve oyun günlüğü aynı panelde, sekmeli. */
export function SideTabs({
  game,
  chat,
  onSend,
  onOpenTrade,
}: {
  game: GameState;
  chat: ChatMessage[];
  onSend: (t: string) => void;
  onOpenTrade?: (id: number) => void;
}) {
  const [tab, setTab] = useState<'chat' | 'log'>('chat');
  const [seen, setSeen] = useState(chat.length);
  const unread = tab === 'chat' ? 0 : chat.length - seen;
  return (
    <section className="panel tabs-panel">
      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'chat'}
          className={tab === 'chat' ? 'tab active' : 'tab'}
          onClick={() => {
            setTab('chat');
            setSeen(chat.length);
          }}
        >
          Sohbet{unread > 0 && <span className="badge">{unread}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'log'}
          className={tab === 'log' ? 'tab active' : 'tab'}
          onClick={() => {
            setTab('log');
            setSeen(chat.length);
          }}
        >
          Oyun günlüğü
        </button>
      </div>
      {tab === 'chat' ? <Chat messages={chat} onSend={onSend} /> : <Log game={game} onOpenTrade={onOpenTrade} />}
    </section>
  );
}
